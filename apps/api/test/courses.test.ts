import { describe, expect, it } from "vitest";
import { courseWithMap, fileForm, harness, json, signUp } from "./helpers.js";

describe("courses and course map", () => {
  it("builds a weighted top-down map from notes and past papers", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const id = await courseWithMap(h, cookie);
    const detail = await json(await h.request("GET", `/api/courses/${id}`, { cookie }));
    expect(detail.job.status).toBe("done");
    expect(detail.course.bigProblem).toMatch(/aim of marketing/i);
    expect(detail.paperCount).toBe(2);
    const concepts = detail.modules.flatMap((m: any) => m.concepts);
    const pricing = concepts.find((c: any) => c.title === "Pricing Strategy");
    expect(pricing.hitsLabel).toBe("In 2 of 2 past papers");
    expect(concepts.length).toBeGreaterThanOrEqual(6);
  });

  it("rejects files without readable text and unsupported types", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie,
        json: { title: "Law", kind: "conceptual" },
      }),
    );
    const tiny = await h.request("POST", `/api/courses/${course.id}/files`, {
      cookie,
      form: fileForm("a.txt", "too short", "notes"),
    });
    expect(tiny.status).toBe(422);
    const exe = await h.request("POST", `/api/courses/${course.id}/files`, {
      cookie,
      form: fileForm("a.exe", "x".repeat(500), "notes"),
    });
    expect(exe.status).toBe(415);
  });

  it("refuses to build without notes", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie,
        json: { title: "Law", kind: "conceptual" },
      }),
    );
    const res = await h.request("POST", `/api/courses/${course.id}/build`, { cookie });
    expect(res.status).toBe(400);
  });

  it("hides other students' courses behind 404", async () => {
    const h = harness();
    const aina = await signUp(h);
    const wei = await signUp(h, "wei@example.com");
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie: aina,
        json: { title: "Law", kind: "conceptual" },
      }),
    );
    expect((await h.request("GET", `/api/courses/${course.id}`, { cookie: wei })).status).toBe(404);
    expect((await h.request("DELETE", `/api/courses/${course.id}`, { cookie: wei })).status).toBe(
      404,
    );
  });

  it("shares a map by code without sharing source files", async () => {
    const h = harness();
    const aina = await signUp(h);
    const id = await courseWithMap(h, aina);
    const firstConcept = (
      await json(await h.request("GET", `/api/courses/${id}`, { cookie: aina }))
    ).modules[0].concepts[0];
    await h.request("GET", `/api/concepts/${firstConcept.id}/bite`, { cookie: aina });
    const { code } = await json(
      await h.request("POST", `/api/courses/${id}/share`, { cookie: aina }),
    );
    expect(code).toMatch(/^[2-9A-Z]{6}$/);

    const wei = await signUp(h, "wei@example.com");
    const joined = await h.request("POST", "/api/courses/join", {
      cookie: wei,
      json: { code: code.toLowerCase() },
    });
    expect(joined.status).toBe(201);
    const { course } = await json(joined);
    const detail = await json(await h.request("GET", `/api/courses/${course.id}`, { cookie: wei }));
    expect(detail.files).toEqual([]);
    expect(detail.paperCount).toBe(2);
    expect(detail.modules.length).toBeGreaterThan(0);
    const copied = detail.modules[0].concepts[0];
    const bite = await json(
      await h.request("GET", `/api/concepts/${copied.id}/bite`, { cookie: wei }),
    );
    expect(bite.bite.reel.length).toBeGreaterThanOrEqual(4);
  });

  it("exports the course as a zip", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const id = await courseWithMap(h, cookie);
    const res = await h.request("GET", `/api/courses/${id}/export`, { cookie });
    expect(res.headers.get("content-type")).toBe("application/zip");
    const { unzipSync, strFromU8 } = await import("fflate");
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["course-map.md", "data.json"]));
    expect(strFromU8(files["course-map.md"]!)).toContain("Pricing Strategy");
  });
});

describe("sample course", () => {
  it("creates the sample course with notes and past papers ready to build", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const res = await h.request("POST", "/api/courses/example", { cookie });
    expect(res.status).toBe(201);
    const { course } = await json(res);
    const detail = await json(await h.request("GET", `/api/courses/${course.id}`, { cookie }));
    expect(detail.files.map((f: any) => f.kind)).toEqual(["notes", "past_paper", "past_paper"]);
    expect(course.examDate).toBe("2027-03-22");
  });
});
