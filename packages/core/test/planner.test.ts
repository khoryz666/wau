import { describe, expect, it } from "vitest";
import { daysUntil, planSession, type PlannerConcept } from "../src/planner.js";
import { newProgress } from "../src/scheduler.js";

const now = new Date("2027-01-10T00:00:00Z");

function concept(id: string, extra: Partial<PlannerConcept> = {}): PlannerConcept {
  return {
    conceptId: id,
    courseId: "k",
    title: id,
    courseTitle: "Course",
    weight: 0.5,
    paperHits: 0,
    order: 0,
    hasQuestion: true,
    progress: null,
    examDate: null,
    ...extra,
  };
}

const studied = (mastery: number, dueAt: string | null) => ({
  ...newProgress("x"),
  mastery,
  dueAt,
  studiedAt: "2027-01-01T00:00:00Z",
});

describe("daysUntil", () => {
  it("counts Malaysia calendar days, including before 8am", () => {
    expect(daysUntil("2027-01-10", new Date("2027-01-09T16:30:00Z"))).toBe(0); // 00:30 on the 10th
    expect(daysUntil("2027-01-10", new Date("2027-01-10T15:00:00Z"))).toBe(0); // 23:00 on the 10th
    expect(daysUntil("2027-01-10", new Date("2027-01-09T15:00:00Z"))).toBe(1);
  });
});

describe("planSession", () => {
  it("puts due reviews first, then weak, then new by weight", () => {
    const plan = planSession(
      [
        concept("new-low", { weight: 0.2 }),
        concept("new-high", { weight: 1, paperHits: 3 }),
        concept("weak", { progress: studied(0.2, "2027-02-01T00:00:00Z") }),
        concept("due", { progress: studied(0.9, "2027-01-09T00:00:00Z") }),
      ],
      15,
      now,
    );
    expect(plan.map((p) => p.conceptId)).toEqual(["due", "weak", "new-high", "new-low"]);
    expect(plan[2]!.reason).toBe("In 3 past papers");
  });

  it("boosts new concepts for a close exam, but not for one that is over", () => {
    const first = (examDate: string) =>
      planSession(
        [concept("dated", { examDate }), concept("later", { weight: 0.6, examDate: "2027-06-01" })],
        2,
        now,
      )[0]!.conceptId;
    expect(first("2027-01-15")).toBe("dated");
    expect(first("2027-01-10")).toBe("dated"); // Today counts until the day ends.
    expect(first("2027-01-09")).toBe("later");
  });

  it("respects the session length", () => {
    const plan = planSession(
      [concept("a"), concept("b"), concept("c")].map((c, i) => ({ ...c, order: i })),
      5,
      now,
    );
    expect(plan.reduce((sum, p) => sum + p.minutes, 0)).toBeLessThanOrEqual(5);
    expect(plan.map((p) => p.conceptId)).toEqual(["a"]);
  });

  it("always returns at least one item when something is available", () => {
    expect(planSession([concept("a")], 2, now)).toHaveLength(1);
  });

  it("skips reviews for concepts without stored questions", () => {
    const plan = planSession(
      [concept("due", { hasQuestion: false, progress: studied(0.9, "2027-01-09T00:00:00Z") })],
      5,
      now,
    );
    expect(plan).toEqual([]);
  });
});
