// Regression tests for bad input, races and limits: things a normal walk through the app never hits.
import { unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { OfflineGenerator } from "@wau/core";
import { courseWithMap, fileForm, harness, json, notes, signUp } from "./helpers.js";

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
    h.deps.db.prepare("UPDATE questions SET type = 'short', options = '[]'").run();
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
    expect(names.filter((n) => n.startsWith("bites/"))).toEqual([
      "bites/01-助詞.md",
      "bites/02-助詞.md",
    ]);
  });
});
