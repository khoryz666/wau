import { describe, expect, it } from "vitest";
import { costOf, effectivePlan, nextReset, weekStart } from "../src/credits.js";

describe("credits", () => {
  it("charges hosted AI only", () => {
    expect(costOf("build_course", "hosted")).toBe(20);
    expect(costOf("build_course", "byok")).toBe(0);
    expect(costOf("final", "offline")).toBe(0);
  });

  it("starts the week on Monday 00:00 Malaysia time", () => {
    // Sunday 2027-01-10 20:00 UTC is Monday 04:00 in Malaysia.
    const start = weekStart(new Date("2027-01-10T20:00:00Z"));
    expect(start.toISOString()).toBe("2027-01-10T16:00:00.000Z");
    expect(nextReset(new Date("2027-01-10T20:00:00Z")).toISOString()).toBe("2027-01-17T16:00:00.000Z");
  });

  it("treats an expired paid plan as free", () => {
    const now = new Date("2027-05-01T00:00:00Z");
    expect(effectivePlan("semester", "2027-04-30T00:00:00Z", now)).toBe("free");
    expect(effectivePlan("semester", "2027-06-30T00:00:00Z", now)).toBe("semester");
  });
});
