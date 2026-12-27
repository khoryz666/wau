import { describe, expect, it } from "vitest";
import { OfflineGenerator } from "@wau/core";
import { courseWithMap, harness, json, signUp } from "./helpers.js";

describe("mock exams", () => {
  it("creates a quiz, saves drafts, submits, shows results and fixes a wrong answer", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    const created = await h.request("POST", `/api/courses/${courseId}/exams`, {
      cookie,
      json: { kind: "quiz" },
    });
    expect(created.status).toBe(201);
    const exam = await json(created);
    expect(exam.items).toHaveLength(5);
    expect(exam.items[0].question.answer).toBeUndefined();

    // Only one exam in progress per course.
    expect(
      (
        await h.request("POST", `/api/courses/${courseId}/exams`, {
          cookie,
          json: { kind: "quiz" },
        })
      ).status,
    ).toBe(409);

    const first = exam.items[0].question;
    await h.request("PUT", `/api/exams/${exam.exam.id}/answers`, {
      cookie,
      json: { questionId: first.id, response: "a draft" },
    });
    const resumed = await json(await h.request("GET", `/api/exams/${exam.exam.id}`, { cookie }));
    expect(resumed.items[0].draft).toBe("a draft");

    const results = await json(
      await h.request("POST", `/api/exams/${exam.exam.id}/submit`, { cookie, json: {} }),
    );
    expect(results.exam.status).toBe("submitted");
    expect(results.items.every((i: any) => i.attempt)).toBe(true);
    const wrong = results.items.find((i: any) => !i.attempt.correct);
    const fix = await json(
      await h.request("POST", `/api/attempts/${wrong.attempt.id}/fix`, { cookie }),
    );
    expect(fix.explanation.length).toBeGreaterThan(10);
    expect(fix.question.answer).toBeUndefined();
  });

  it("charges hosted AI by plan credits and never charges BYOK", async () => {
    const h = harness();
    const cookie = await signUp(h);
    const courseId = await courseWithMap(h, cookie);
    h.ai.mode = "hosted";
    h.ai.generator = new OfflineGenerator();

    await h.request("POST", `/api/courses/${courseId}/exams`, { cookie, json: { kind: "final" } });
    let me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.spent).toBe(12);

    // Abandon and spend the rest; a final costs 12, Free has 40.
    const exams = await json(await h.request("GET", `/api/courses/${courseId}/exams`, { cookie }));
    await h.request("POST", `/api/exams/${exams.exams[0].id}/abandon`, { cookie });
    for (let i = 0; i < 2; i++) {
      const res = await json(
        await h.request("POST", `/api/courses/${courseId}/exams`, {
          cookie,
          json: { kind: "final" },
        }),
      );
      await h.request("POST", `/api/exams/${res.exam.id}/abandon`, { cookie });
    }
    const blocked = await h.request("POST", `/api/courses/${courseId}/exams`, {
      cookie,
      json: { kind: "final" },
    });
    expect(blocked.status).toBe(402);
    expect((await json(blocked)).error.message).toMatch(/Credits reset on Monday/);

    h.ai.mode = "byok";
    expect(
      (
        await h.request("POST", `/api/courses/${courseId}/exams`, {
          cookie,
          json: { kind: "final" },
        })
      ).status,
    ).toBe(201);
    me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.spent).toBe(36);

    // Credits reset on Monday 00:00 Malaysia time.
    h.clock.now = new Date("2027-03-08T00:00:00Z");
    me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.remaining).toBe(40);
  });

  it("caps hosted course builds per plan", async () => {
    const h = harness();
    const cookie = await signUp(h);
    h.ai.mode = "hosted";
    await courseWithMap(h, cookie);
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.builds).toMatchObject({ limit: 1, used: 1, remaining: 0 });
    const { course } = await json(
      await h.request("POST", "/api/courses", {
        cookie,
        json: { title: "Two", kind: "conceptual" },
      }),
    );
    const { fileForm, notes } = await import("./helpers.js");
    await h.request("POST", `/api/courses/${course.id}/files`, {
      cookie,
      form: fileForm("n.md", notes, "notes"),
    });
    expect((await h.request("POST", `/api/courses/${course.id}/build`, { cookie })).status).toBe(
      402,
    );
  });

  it("lets an admin record a paid plan, which raises the caps", async () => {
    const h = harness();
    const cookie = await signUp(h);
    expect(
      (
        await h.request("POST", "/api/admin/plan", {
          json: { email: "aina@example.com", plan: "semester", expiresAt: "2027-07-01T00:00:00Z" },
        })
      ).status,
    ).toBe(403);
    await h.request("POST", "/api/admin/plan", {
      headers: { "x-admin-token": "admin-test" },
      json: { email: "aina@example.com", plan: "semester", expiresAt: "2027-07-01T00:00:00.000Z" },
    });
    const me = await json(await h.request("GET", "/api/me", { cookie }));
    expect(me.usage.credits.allowance).toBe(300);
    expect(me.usage.builds.limit).toBe(8);
  });
});
