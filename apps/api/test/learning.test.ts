import { describe, expect, it, vi } from "vitest";
import { courseWithMap, harness, json, signUp } from "./helpers.js";

async function setup() {
  const h = harness();
  const cookie = await signUp(h);
  const courseId = await courseWithMap(h, cookie);
  const detail = await json(await h.request("GET", `/api/courses/${courseId}`, { cookie }));
  const concepts = detail.modules.flatMap((m: any) => m.concepts);
  return { h, cookie, courseId, concepts };
}

describe("bites, answers and memory", () => {
  it("serves a bite without the check's answer, then marks it", async () => {
    const { h, cookie, concepts } = await setup();
    const bite = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    expect(bite.check.answer).toBeUndefined();
    expect(bite.next).toBe(concepts[1].id);
    const correctOption = (
      h.deps.db.prepare("SELECT answer FROM questions WHERE id = ?").get(bite.check.id) as {
        answer: string;
      }
    ).answer;
    const result = await json(
      await h.request("POST", `/api/questions/${bite.check.id}/answer`, {
        cookie,
        json: { response: correctOption },
      }),
    );
    expect(result.correct).toBe(true);
    expect(result.mastery).toBeGreaterThan(0);
  });

  it("stores the bite once and reuses it", async () => {
    const { h, cookie, concepts } = await setup();
    const a = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    const b = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    expect(a.bite.id).toBe(b.bite.id);
  });

  it("records a misconception on a wrong answer and sends it to the next generation", async () => {
    const { h, cookie, concepts } = await setup();
    const bite = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    const wrong = bite.check.options.find((o: string) => o.startsWith("It ")) ?? "definitely wrong";
    const result = await json(
      await h.request("POST", `/api/questions/${bite.check.id}/answer`, {
        cookie,
        json: { response: wrong },
      }),
    );
    expect(result.correct).toBe(false);
    const memory = await json(await h.request("GET", "/api/me/memory", { cookie }));
    expect(memory.entries[0].kind).toBe("misconception");

    const spy = vi.spyOn(h.ai.generator, "writeBite");
    await h.request("GET", `/api/concepts/${concepts[1].id}/bite`, { cookie });
    expect(spy.mock.calls[0]![0].course.memory.misconceptions[0]).toContain(concepts[0].title);
  });

  it("resolves a misconception after two later correct answers", async () => {
    const { h, cookie, concepts } = await setup();
    const bite = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    const answer = (
      h.deps.db.prepare("SELECT answer FROM questions WHERE id = ?").get(bite.check.id) as {
        answer: string;
      }
    ).answer;
    await h.request("POST", `/api/questions/${bite.check.id}/answer`, {
      cookie,
      json: { response: "wrong" },
    });
    for (let i = 0; i < 2; i++) {
      h.clock.now = new Date(h.clock.now.getTime() + 60_000);
      await h.request("POST", `/api/questions/${bite.check.id}/answer`, {
        cookie,
        json: { response: answer },
      });
    }
    const memory = await json(await h.request("GET", "/api/me/memory", { cookie }));
    expect(memory.entries.find((e: any) => e.kind === "misconception").resolvedAt).not.toBeNull();
  });

  it("checks a teach-back and lets the student delete memory", async () => {
    const { h, cookie, concepts } = await setup();
    const res = await json(
      await h.request("POST", `/api/concepts/${concepts[0].id}/teachback`, {
        cookie,
        json: { explanation: "It is about something vague that I do not really remember well." },
      }),
    );
    expect(res.score).toBeGreaterThanOrEqual(0);
    expect(res.missing.length).toBeGreaterThan(0);
    const { entries } = await json(await h.request("GET", "/api/me/memory", { cookie }));
    expect((await h.request("DELETE", `/api/me/memory/${entries[0].id}`, { cookie })).status).toBe(
      200,
    );
  });

  it("flags a bite so the next open writes a fresh one", async () => {
    const { h, cookie, concepts } = await setup();
    const first = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    await h.request("POST", `/api/concepts/${concepts[0].id}/bite/flag`, { cookie });
    const second = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    expect(second.bite.id).not.toBe(first.bite.id);
  });
});

describe("today", () => {
  it("starts with new high-weight bites, then brings studied concepts back for review", async () => {
    const { h, cookie, concepts } = await setup();
    const first = await json(await h.request("GET", "/api/today?minutes=15", { cookie }));
    expect(first.items[0].type).toBe("bite");
    expect(first.nextExam.daysLeft).toBe(19);

    const bite = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/bite`, { cookie }),
    );
    const answer = (
      h.deps.db.prepare("SELECT answer FROM questions WHERE id = ?").get(bite.check.id) as {
        answer: string;
      }
    ).answer;
    await h.request("POST", `/api/questions/${bite.check.id}/answer`, {
      cookie,
      json: { response: answer },
    });
    h.clock.now = new Date(h.clock.now.getTime() + 2 * 86_400_000);
    const later = await json(await h.request("GET", "/api/today?minutes=5", { cookie }));
    expect(later.items[0]).toMatchObject({ type: "review", conceptId: concepts[0].id });
    const review = await json(
      await h.request("GET", `/api/concepts/${concepts[0].id}/review`, { cookie }),
    );
    expect(review.question.answer).toBeUndefined();
  });
});
