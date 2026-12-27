// Regression tests for bad input, races and limits: things a normal walk through the app never hits.
import { describe, expect, it } from "vitest";
import { fileForm, harness, json, signUp } from "./helpers.js";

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
