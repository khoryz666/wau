import { describe, expect, it } from "vitest";
import {
  BUILD_LIMIT,
  costOf,
  effectivePlan,
  nextReset,
  WEEKLY_ALLOWANCE,
  weekStart,
} from "../src/credits.js";

describe("credits", () => {
  it("charges hosted AI only", () => {
    expect(costOf("quiz", "hosted")).toBe(3);
    expect(costOf("quiz", "byok")).toBe(0);
    expect(costOf("final", "offline")).toBe(0);
  });

  it("starts the week on Monday 00:00 Malaysia time", () => {
    // Sunday 2027-01-10 20:00 UTC is Monday 04:00 in Malaysia.
    const start = weekStart(new Date("2027-01-10T20:00:00Z"));
    expect(start.toISOString()).toBe("2027-01-10T16:00:00.000Z");
    expect(nextReset(new Date("2027-01-10T20:00:00Z")).toISOString()).toBe(
      "2027-01-17T16:00:00.000Z",
    );
  });

  it("keeps the Semester Pass worst case within its net revenue", () => {
    // Worst real costs in USD from docs/business-model.md: 0.001 per credit, 0.25 per build.
    const worst = WEEKLY_ALLOWANCE.semester * 17 * 0.001 + BUILD_LIMIT.semester.count * 0.25;
    const netRevenue = (39 * 0.92) / 4.4;
    expect(worst).toBeLessThan(netRevenue);
  });

  it("treats an expired paid plan as free", () => {
    const now = new Date("2027-05-01T00:00:00Z");
    expect(effectivePlan("semester", "2027-04-30T00:00:00Z", now)).toBe("free");
    expect(effectivePlan("semester", "2027-06-30T00:00:00Z", now)).toBe("semester");
  });
});
