import { describe, expect, it } from "vitest";
import { clampWords, LIMITS, normalizeBite, normalizeQuestion } from "../src/schemas.js";

describe("normalizers", () => {
  it("clamps words with an ellipsis only when cut", () => {
    expect(clampWords("one two three", 3)).toBe("one two three");
    expect(clampWords("one two three four", 3)).toBe("one two three...");
  });

  it("repairs an mcq whose answer is missing from the options", () => {
    const q = normalizeQuestion({
      conceptIndex: 0,
      type: "mcq",
      prompt: "Pick",
      options: ["a", "b", "c", "d"],
      answer: "e",
      rubric: [],
      explanation: "",
    });
    expect(q.options).toHaveLength(4);
    expect(q.options).toContain("e");
  });

  it("enforces reel and text limits", () => {
    const long = Array.from({ length: 200 }, (_, i) => `w${i}`).join(" ");
    const bite = normalizeBite({
      reel: [{ headline: long, line: long, visual: "title", items: [] }],
      text: long,
      keyTerms: ["a", "a", "b"],
      check: {
        conceptIndex: 0,
        type: "cloze",
        prompt: "x _____",
        options: ["x"],
        answer: "y",
        rubric: [],
        explanation: "",
      },
    });
    expect(bite.reel.length).toBe(LIMITS.reelScenesMin);
    expect(bite.reel[0]!.headline.split(" ").length).toBe(LIMITS.headlineWords);
    expect(bite.text.split(" ").length).toBe(LIMITS.textWords);
    expect(bite.keyTerms).toEqual(["a", "b"]);
    expect(bite.check.options).toEqual([]);
  });

  it("asks an unusable multiple choice question openly instead", () => {
    const draft = {
      conceptIndex: 0,
      type: "mcq" as const,
      prompt: "Why?",
      options: ["Only one"],
      answer: "Only one",
      rubric: ["reason"],
      explanation: "",
    };
    expect(normalizeQuestion(draft)).toMatchObject({ type: "short", options: [] });
    expect(normalizeQuestion({ ...draft, options: ["a", "b"], answer: "" }).type).toBe("short");
  });
});
