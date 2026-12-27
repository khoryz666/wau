import { describe, expect, it } from "vitest";
import { applyTeachback, DAY_MS, isDue, newProgress, review } from "../src/scheduler.js";

const now = new Date("2027-01-10T00:00:00Z");

describe("review", () => {
  it("grows the interval on consecutive correct answers", () => {
    let p = newProgress("c1");
    p = review(p, { correct: true, now });
    expect(p.intervalDays).toBe(1);
    p = review(p, { correct: true, now });
    expect(p.intervalDays).toBe(3);
    p = review(p, { correct: true, now });
    expect(p.intervalDays).toBe(Math.round(3 * 2.55));
  });

  it("resets and lowers ease on a miss, due again in ten minutes", () => {
    let p = review(newProgress("c1"), { correct: true, now });
    p = review(p, { correct: false, now });
    expect(p.reps).toBe(0);
    expect(p.lapses).toBe(1);
    expect(p.ease).toBeCloseTo(2.35);
    expect(new Date(p.dueAt!).getTime() - now.getTime()).toBe(10 * 60_000);
  });

  it("never schedules past half the time left before the exam", () => {
    let p = newProgress("c1");
    for (let i = 0; i < 6; i++)
      p = review(p, { correct: true, now, examDate: "2027-01-20T00:00:00Z" });
    expect(p.intervalDays).toBeLessThanOrEqual(5);
  });

  it("goes back to normal spacing once the exam is over", () => {
    let p = newProgress("c1");
    for (let i = 0; i < 4; i++)
      p = review(p, {
        correct: true,
        now,
        examDate: new Date(now.getTime() - 5 * DAY_MS).toISOString(),
      });
    expect(p.intervalDays).toBeGreaterThan(5);
  });

  it("moves mastery gradually", () => {
    const p = review(newProgress("c1"), { correct: true, now });
    expect(p.mastery).toBeCloseTo(0.35);
    expect(applyTeachback(p, 10).mastery).toBeCloseTo(0.675);
  });

  it("reports due status", () => {
    const p = review(newProgress("c1"), { correct: true, now });
    expect(isDue(p, now)).toBe(false);
    expect(isDue(p, new Date(now.getTime() + DAY_MS))).toBe(true);
  });
});
