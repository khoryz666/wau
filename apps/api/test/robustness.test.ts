// Regression tests for bad input, races and limits: things a normal walk through the app never hits.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { deflateSync } from "node:zlib";
import { unzipSync, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { OfflineGenerator } from "@wau/core";
import { createApp } from "../src/app.js";
import { loadApiKey, saveApiKey } from "../src/auth/keyVault.js";
import { migrate } from "../src/db/database.js";
import { extractFileText } from "../src/lib/extract.js";
import { isPublicAddress, publicFetch } from "../src/lib/publicFetch.js";
import { waitForJob } from "../src/services/build.js";
import { courseWithMap, fileForm, harness, json, notes, signUp, type Harness } from "./helpers.js";

describe("bad input", () => {
  it("explains unreadable files, missing files and impossible dates instead of failing", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const create = (examDate: string, title = "Law") =>
      h.request("POST", "/api/courses", { cookie, json: { title, kind: "conceptual", examDate } });
    expect((await create("2027-02-30")).status).toBe(400);
    const { course } = await json(await create("2027-02-28"));
    const files = `/api/courses/${course.id}/files`;
    for (const name of ["broken.pdf", "broken.docx"]) {
      const res = await h.request("POST", files, {
        cookie,
        form: fileForm(name, "not really a document", "notes"),
      });
      expect(res.status).toBe(422);
      expect((await json(res)).error.message).toMatch(/could not open/);
    }
    expect((await h.request("POST", files, { cookie, json: {} })).status).toBe(400);
    expect((await create("2027-02-28", "x".repeat(2 * 1024 * 1024))).status).toBe(413);
  });
});

describe("exams", () => {
  it("creates and marks an exam once, however many times the button is pressed", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    h.ai.mode = "hosted";
    const create = () =>
      h.request("POST", `/api/courses/${courseId}/exams`, { cookie, json: { kind: "quiz" } });
    const [a, b] = await Promise.all((await Promise.all([create(), create()])).map((r) => json(r)));
    expect(b.exam.id).toBe(a.exam.id);
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.spent).toBe(3);

    const submit = () => h.request("POST", `/api/exams/${a.exam.id}/submit`, { cookie, json: {} });
    await Promise.all([submit(), submit()]);
    const { n } = h.deps.db.prepare("SELECT COUNT(*) AS n FROM attempts").get() as { n: number };
    expect(n).toBe(5);
  });

  it("keeps answers hidden while the exam is running", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const exam = await json(
      await h.request("POST", `/api/courses/${courseId}/exams`, { cookie, json: { kind: "quiz" } }),
    );
    const { id, conceptId } = exam.items[0].question;
    const answer = () =>
      h.request("POST", `/api/questions/${id}/answer`, { cookie, json: { response: "x" } });
    expect((await answer()).status).toBe(400);
    const review = () => h.request("GET", `/api/concepts/${conceptId}/review`, { cookie });
    expect((await review()).status).toBe(404);
    await h.request("POST", `/api/exams/${exam.exam.id}/submit`, { cookie, json: {} });
    expect((await review()).status).toBe(200);
  });
});

describe("hosted spending limits", () => {
  it("charges a fix once until its question is answered", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const { check } = await json(
      await h.request("GET", `/api/concepts/${modules[0].concepts[0].id}/bite`, { cookie }),
    );
    const answer = async (id: string) =>
      json(
        await h.request("POST", `/api/questions/${id}/answer`, { cookie, json: { response: "x" } }),
      );
    const { attemptId } = await answer(check.id);
    h.ai.mode = "hosted";
    const open = async () =>
      json(await h.request("POST", `/api/attempts/${attemptId}/fix`, { cookie }));
    const spent = async () =>
      (await json(await h.request("GET", "/api/me", { cookie }))).usage.credits.spent;
    const [first, parallel] = await Promise.all([open(), open()]);
    expect(parallel).toEqual(first);
    expect(await open()).toEqual(first);
    expect(await spent()).toBe(1);
    await answer(first.question.id);
    expect((await open()).question.id).not.toBe(first.question.id);
    expect(await spent()).toBe(2);
  });

  it("does not let parallel requests share the same last credits", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const ids = modules.flatMap((m: any) => m.concepts.map((c: any) => c.id));
    h.ai.mode = "hosted";
    h.deps.db
      .prepare("INSERT INTO usage_ledger SELECT 'x', id, 'credits', 38, 'test', ? FROM users")
      .run(h.clock.now.toISOString());
    const res = await Promise.all(
      ids.slice(0, 5).map((id: string) => h.request("GET", `/api/concepts/${id}/bite`, { cookie })),
    );
    expect(res.map((r) => r.status).sort()).toEqual([200, 200, 402, 402, 402]);
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.remaining).toBe(0);
  });

  it("writes a bite once for simultaneous opens, and refunds nothing it did not charge", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const open = () =>
      h.request("GET", `/api/concepts/${modules[0].concepts[0].id}/bite`, { cookie });
    h.ai.mode = "hosted";
    h.ai.generator = Object.assign(new OfflineGenerator(), {
      writeBite: () => Promise.reject(new Error("AI down")),
    });
    expect((await open()).status).toBe(500);
    h.ai.generator = new OfflineGenerator();
    expect((await Promise.all([open(), open()])).map((r) => r.status)).toEqual([200, 200]);
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.spent).toBe(1);
  });

  it("asks the AI to mark a written answer only the first time", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const { check } = await json(
      await h.request("GET", `/api/concepts/${modules[0].concepts[0].id}/bite`, { cookie }),
    );
    h.deps.db.prepare("UPDATE questions SET type = 'short', options = '[]', hosted = 1").run();
    let calls = 0;
    h.ai.mode = "hosted";
    h.ai.generator = Object.assign(new OfflineGenerator(), {
      gradeAnswer: async () => ({ score: ++calls && 1, feedback: "Good.", misconception: null }),
    });
    for (let i = 0; i < 3; i++) {
      const res = await h.request("POST", `/api/questions/${check.id}/answer`, {
        cookie,
        json: { response: "my own words" },
      });
      expect(res.status).toBe(200);
    }
    expect(calls).toBe(1);
  });

  it("marks an exam written with the student's own key locally once the key is gone", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    let calls = 0;
    h.ai.generator = Object.assign(new OfflineGenerator(), {
      gradeAnswer: async () => ({ score: ++calls && 1, feedback: "Good.", misconception: null }),
    });
    const marksFor = async (writtenWith: "byok" | "hosted") => {
      h.ai.mode = writtenWith;
      const { exam, items } = await json(
        await h.request("POST", `/api/courses/${courseId}/exams`, {
          cookie,
          json: { kind: "quiz" },
        }),
      );
      h.ai.mode = "hosted";
      const answers = Object.fromEntries(items.map((i: any) => [i.question.id, "my own words"]));
      calls = 0;
      const url = `/api/exams/${exam.id}/submit`;
      expect((await h.request("POST", url, { cookie, json: { answers } })).status).toBe(200);
      return calls;
    };
    expect(await marksFor("byok")).toBe(0);
    expect(await marksFor("hosted")).toBe(2);
  });

  it("keeps AI marking for questions paid for before the upgrade", () => {
    const { db } = harness().deps;
    db.exec("ALTER TABLE questions DROP COLUMN hosted; PRAGMA user_version = 4;");
    for (const id of ["paid", "never"])
      db.exec(`
        INSERT INTO users VALUES ('${id}', '${id}', 'x', 'x', 'free', NULL, 'now');
        INSERT INTO courses (id, user_id, title, kind, created_at) VALUES ('${id}', '${id}', 't', 'conceptual', 'now');
        INSERT INTO modules VALUES ('${id}', '${id}', 0, 't', 's');
        INSERT INTO concepts VALUES ('${id}', '${id}', '${id}', 0, 't', 'w', 'h', 's', 'e', '[]', 0, 0.5);
        INSERT INTO questions VALUES ('${id}', '${id}', '${id}', 'short', 'p', '[]', 'a', '[]', 'e', 'exam', 0, 'now');
      `);
    db.exec("INSERT INTO usage_ledger VALUES ('l', 'paid', 'credits', 3, 'quiz', 'now')");
    migrate(db);
    expect(db.prepare("SELECT id, hosted FROM questions ORDER BY id").all()).toEqual([
      { id: "never", hosted: 0 },
      { id: "paid", hosted: 1 },
    ]);
  });

  it("counts a running build against the cap", async () => {
    const h = harness();
    const cookie = await signUp(h);
    h.ai.mode = "hosted";
    const builds = [];
    for (const title of ["One", "Two"]) {
      const { course } = await json(
        await h.request("POST", "/api/courses", { cookie, json: { title, kind: "conceptual" } }),
      );
      await h.request("POST", `/api/courses/${course.id}/files`, {
        cookie,
        form: fileForm("n.md", notes, "notes"),
      });
      builds.push(`/api/courses/${course.id}/build`);
    }
    const res = await Promise.all(builds.map((url) => h.request("POST", url, { cookie })));
    expect(res.map((r) => r.status).sort()).toEqual([202, 402]);
  });

  it("charges for AI work whose course is deleted meanwhile, and keeps a building course", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    h.ai.mode = "hosted";
    const usage = async () => (await json(await h.request("GET", "/api/me", { cookie }))).usage;
    const remove = () => h.request("DELETE", `/api/courses/${courseId}`, { cookie });

    const build = () => h.request("POST", `/api/courses/${courseId}/build`, { cookie });
    h.ai.generator = Object.assign(new OfflineGenerator(), {
      buildCourseMap: () => Promise.reject(new Error("AI down")),
    });
    await waitForJob((await json(await build())).job.id);
    expect((await usage()).builds.used).toBe(0);

    let answer = () => {};
    let gate = new Promise<void>((resolve) => (answer = resolve));
    const real = new OfflineGenerator();
    h.ai.generator = Object.assign(new OfflineGenerator(), {
      buildCourseMap: (input: any) => gate.then(() => real.buildCourseMap(input)),
      writeQuestions: (input: any) => gate.then(() => real.writeQuestions(input)),
      writeBite: (input: any) => gate.then(() => real.writeBite(input)),
    });
    // Charged once the AI has answered, even when saving the map fails.
    h.deps.db.exec(
      "CREATE TRIGGER broken BEFORE INSERT ON modules BEGIN SELECT RAISE(ABORT, 'x'); END",
    );
    const { job } = await json(await build());
    expect((await remove()).status).toBe(409);
    answer();
    await waitForJob(job.id);
    expect((await usage()).builds.used).toBe(1);

    // The AI answers only after the course is gone.
    gate = new Promise<void>((resolve) => (answer = resolve));
    const exam = h.request("POST", `/api/courses/${courseId}/exams`, {
      cookie,
      json: { kind: "quiz" },
    });
    const bite = h.request("GET", `/api/concepts/${modules[0].concepts[0].id}/bite`, { cookie });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect((await remove()).status).toBe(200);
    answer();
    expect([(await exam).status, (await bite).status]).toEqual([404, 404]);
    expect((await usage()).credits.spent).toBe(4);
  });
});

describe("export", () => {
  it("keeps every bite when titles are not in Latin script", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const [first, second] = modules[0].concepts;
    h.deps.db.prepare("UPDATE concepts SET title = '助詞' WHERE id = ?").run(first.id);
    h.deps.db.prepare("UPDATE concepts SET title = '助詞' WHERE id = ?").run(second.id);
    for (const c of [first, second])
      await h.request("GET", `/api/concepts/${c.id}/bite`, { cookie });
    const res = await h.request("GET", `/api/courses/${courseId}/export`, { cookie });
    const names = Object.keys(unzipSync(new Uint8Array(await res.arrayBuffer())));
    expect(names.filter((n) => n.startsWith("bites/")).sort()).toEqual([
      "bites/01-助詞.md",
      "bites/02-助詞.md",
    ]);
  });
});

describe("rebuilding a map", () => {
  it("keeps progress and bites for concepts with the same title", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const load = async () =>
      json(await h.request("GET", `/api/courses/${courseId}`, { cookie })).then((d) =>
        d.modules.flatMap((m: any) => m.concepts),
      );
    const before = await load();
    const { check } = await json(
      await h.request("GET", `/api/concepts/${before[0].id}/bite`, { cookie }),
    );
    await h.request("POST", `/api/questions/${check.id}/answer`, {
      cookie,
      json: { response: "wrong" },
    });
    const { exam } = await json(
      await h.request("POST", `/api/courses/${courseId}/exams`, {
        cookie,
        json: { kind: "midterm" },
      }),
    );
    h.deps.db.prepare("UPDATE concepts SET title = 'Dropped' WHERE id = ?").run(before[1].id);
    const { job } = await json(
      await h.request("POST", `/api/courses/${courseId}/build`, { cookie }),
    );
    await waitForJob(job.id);
    const after = await load();
    expect(after.map((c: any) => c.title)).toEqual(before.map((c: any) => c.title));
    expect(after[0]).toMatchObject({ id: before[0].id, studied: true });
    expect(after[1].id).not.toBe(before[1].id);
    expect(h.deps.db.prepare("SELECT COUNT(*) AS n FROM bites").get()).toEqual({ n: 1 });
    const running = await json(await h.request("GET", `/api/exams/${exam.id}`, { cookie }));
    expect(running.items.length).toBeLessThan(15);
    expect(running.exam.maxScore).toBe(running.items.length);
  });
});

describe("addresses", () => {
  it("only lets a student's AI address point at the public internet", async () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "192.168.1.1", "0.0.0.0"])
      expect(isPublicAddress(a, 4)).toBe(false);
    for (const a of ["::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "2002:7f00:1::"])
      expect(isPublicAddress(a, 6)).toBe(false);
    expect(isPublicAddress("8.8.8.8", 4)).toBe(true);
    expect(isPublicAddress("2606:4700::1111", 6)).toBe(true);
    await expect(publicFetch("http://8.8.8.8/")).rejects.toThrow(/HTTPS/);
    await expect(publicFetch("https://127.0.0.1/")).rejects.toThrow(/not public/);
    await expect(publicFetch("https://[::1]/")).rejects.toThrow(/not public/);
  });

  it("ignores a faked X-Forwarded-For unless a proxy is configured", async () => {
    const attempt = async (h: Harness, i: number) =>
      (
        await h.request("POST", "/api/auth/signin", {
          json: { email: "x@y.co", password: "nope" },
          headers: { "x-forwarded-for": `9.9.9.${i}` },
        })
      ).status;
    const direct = harness();
    for (let i = 0; i < 10; i++) await attempt(direct, i);
    expect(await attempt(direct, 10)).toBe(429);
    const proxied = harness();
    proxied.deps.config.trustProxy = true;
    for (let i = 0; i < 10; i++) await attempt(proxied, i);
    expect(await attempt(proxied, 10)).toBe(401);
  });
});

describe("fixes", () => {
  it("says a blank answer was left blank", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { exam } = await json(
      await h.request("POST", `/api/courses/${courseId}/exams`, { cookie, json: { kind: "quiz" } }),
    );
    const { items } = await json(
      await h.request("POST", `/api/exams/${exam.id}/submit`, { cookie, json: {} }),
    );
    const fix = await json(
      await h.request("POST", `/api/attempts/${items[0].attempt.id}/fix`, { cookie }),
    );
    expect(fix.explanation).toMatch(/^Left this blank: /);
  });
});

describe("flags", () => {
  it("takes a flagged question out of reviews", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const { modules } = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
    const id = modules[0].concepts[0].id;
    await h.request("GET", `/api/concepts/${id}/bite`, { cookie });
    const review = () => h.request("GET", `/api/concepts/${id}/review`, { cookie });
    const { question } = await json(await review());
    await h.request("POST", `/api/questions/${question.id}/flag`, { cookie });
    expect((await review()).status).toBe(404);
  });
});

/** A one-page PDF with the given page content, compressed. */
function pdf(content: Buffer): Buffer {
  const stream = deflateSync(content);
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}/Filter/FlateDecode>>stream\n${stream.toString("latin1")}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  const body = objects.map((o, i) => `${i + 1} 0 obj\n${o}\nendobj\n`).join("");
  return Buffer.from(`%PDF-1.4\n${body}trailer<</Size 6/Root 1 0 R>>`, "latin1");
}

describe("staying up", () => {
  it("rejects a small document that unpacks to a huge one", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie,
        json: { title: "Law", kind: "conceptual" },
      }),
    );
    const bomb = zipSync({ "word/document.xml": new Uint8Array(201 * 1024 * 1024) });
    const upload = async (bytes: Uint8Array) =>
      (
        await h.request("POST", `/api/courses/${course.id}/files`, {
          cookie,
          form: fileForm("bomb.docx", Buffer.from(bytes), "notes"),
        })
      ).status;
    expect(await upload(bomb)).toBe(413);

    // The same file claiming to be small must not be unpacked past what it claims.
    const liar = Buffer.from(bomb);
    liar.writeUInt32LE(1000, 22);
    liar.writeUInt32LE(1000, liar.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 24);
    const before = process.resourceUsage().maxRSS;
    expect(await upload(liar)).toBe(422);
    expect(process.resourceUsage().maxRSS - before).toBeLessThan(100 * 1024);
  }, 60_000); // Building the 200 MB document alone can take seconds.

  it("cleans up a long run of spaces without freezing", async () => {
    const text = `${"Contracts need an offer. ".repeat(20)}\n`;
    const start = Date.now();
    const file = await extractFileText("a.txt", Buffer.from(`${text}${" ".repeat(60_000)}x`));
    expect(Date.now() - start).toBeLessThan(1000);
    expect(file.text.startsWith(`${text.trimEnd()}\n`)).toBe(true);
  });

  it("stops reading a small PDF that unpacks to a huge one, without blocking anyone", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie,
        json: { title: "Law", kind: "conceptual" },
      }),
    );
    const upload = (page: Buffer) =>
      h.request("POST", `/api/courses/${course.id}/files`, {
        cookie,
        form: fileForm("a.pdf", pdf(page), "notes"),
      });
    const lines = "(Contracts need an offer and an acceptance.) Tj 0 -14 Td ".repeat(10);
    const good = await upload(Buffer.from(`BT /F1 12 Tf 10 180 Td ${lines} ET`));
    expect(good.status).toBe(201);
    expect((await json(good)).file.pageCount).toBe(1);

    let last = Date.now();
    let longestStall = 0;
    const heartbeat = setInterval(() => {
      longestStall = Math.max(longestStall, Date.now() - last);
      last = Date.now();
    }, 20);
    const bomb = Buffer.alloc(600 * 1024 * 1024, " ");
    const body = pdf(bomb);
    last = Date.now();
    longestStall = 0;
    const form = fileForm("bomb.pdf", body, "notes");
    const url = `/api/courses/${course.id}/files`;
    const reading = h.request("POST", url, { cookie, form });
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect((await h.request("POST", url, { cookie, form })).status).toBe(429);
    const res = await reading;
    clearInterval(heartbeat);
    expect(res.status).toBe(413);
    expect((await json(res)).error.message).toMatch(/Split it/);
    expect(longestStall).toBeLessThan(1000);
  }, 60_000);

  it("sends the web app compressed", async () => {
    const h = harness();
    const webDist = mkdtempSync(path.join(tmpdir(), "wau-web-"));
    writeFileSync(path.join(webDist, "app.js"), "let a = 1;\n".repeat(1000));
    const app = createApp({ ...h.deps, config: { ...h.deps.config, webDist } });
    const res = await app.request("/app.js", { headers: { "accept-encoding": "gzip" } });
    const { byteLength } = await res.arrayBuffer();
    rmSync(webDist, { recursive: true });
    expect(res.headers.get("content-encoding")).toBe("gzip");
    expect(byteLength).toBeLessThan(1000);
  });

  it("indexes every foreign key, so deletes do not scan whole tables", () => {
    const { db } = harness().deps;
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as {
      name: string;
    }[];
    for (const { name } of tables) {
      const indexed = (db.pragma(`index_list(${name})`) as { name: string }[]).map(
        (i) => (db.pragma(`index_info(${i.name})`) as { name: string }[])[0]!.name,
      );
      for (const fk of db.pragma(`foreign_key_list(${name})`) as { from: string }[])
        expect(indexed, `${name}.${fk.from}`).toContain(fk.from);
    }
  });

  it("still serves a student whose saved key can no longer be decrypted", () => {
    const h = harness();
    const { db, config } = h.deps;
    db.prepare("INSERT INTO users VALUES ('u', 'e', 'x', 'x', 'free', NULL, 'now')").run();
    const key = {
      provider: "openai-compatible" as const,
      apiKey: "test-key",
      baseUrl: "https://llm.example.com/v1",
      model: "test-model",
    };
    saveApiKey(db, config.secret, "u", key, h.clock.now);
    expect(loadApiKey(db, config.secret, "u")?.apiKey).toBe("test-key");
    expect(loadApiKey(db, Buffer.alloc(32, 1), "u")).toBeNull();
  });
});
