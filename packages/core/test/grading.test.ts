import { describe, expect, it } from "vitest";
import { gradeLocally, levenshtein } from "../src/grading.js";

describe("gradeLocally", () => {
  const mcq = {
    type: "mcq" as const,
    answer: "Penetration",
    rubric: [],
    explanation: "Low price wins share.",
  };

  it("marks mcq by exact option, ignoring case and punctuation", () => {
    expect(gradeLocally(mcq, "penetration.").score).toBe(1);
    const wrong = gradeLocally(mcq, "Skimming");
    expect(wrong.score).toBe(0);
    expect(wrong.misconception).toContain("Skimming");
  });

  it("tells options apart when they differ only in punctuation", () => {
    const code = { ...mcq, answer: "C", options: ["C", "C++", "++"] };
    expect(gradeLocally(code, "C").score).toBe(1);
    expect(gradeLocally(code, "C++").score).toBe(0);
    expect(gradeLocally({ ...code, answer: "++" }, "++").score).toBe(1);
  });

  it("forgives one typo in longer cloze answers", () => {
    const cloze = { type: "cloze" as const, answer: "positioning", rubric: [], explanation: "" };
    expect(gradeLocally(cloze, "positoning").score).toBe(1);
    expect(gradeLocally({ ...cloze, answer: "price" }, "prize").score).toBe(0);
  });

  it("marks short answers by rubric coverage offline", () => {
    const short = {
      type: "short" as const,
      answer: "",
      rubric: ["low price", "market share"],
      explanation: "",
    };
    expect(gradeLocally(short, "A low price helps win market share").score).toBe(1);
    expect(gradeLocally(short, "It is about price").misconception).not.toBeNull();
  });

  it("gives zero for empty answers", () => {
    expect(gradeLocally(mcq, "   ").score).toBe(0);
  });

  it("computes edit distance", () => {
    expect(levenshtein("kitten", "sitting")).toBe(3);
  });
});
