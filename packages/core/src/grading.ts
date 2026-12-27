/**
 * Local marking (FR-53).
 *
 * Intent: anything that can be marked without AI is marked here, instantly and for free:
 * multiple choice and cloze always, short answers only in offline mode. Cloze forgives one typo
 * on longer words because a spelling slip is not a misunderstanding. Short answers in offline
 * mode are marked by rubric term coverage, which is rough, so the feedback says so.
 */
import type { Question } from "./types.js";
import type { GradeResult } from "./schemas.js";
import { overlap } from "./text.js";

export const PASS_MARK = 0.6;

export function canGradeLocally(question: Pick<Question, "type">): boolean {
  return question.type === "mcq" || question.type === "cloze";
}

export function gradeLocally(
  question: Pick<Question, "type" | "answer" | "rubric" | "explanation"> & { options?: string[] },
  response: string,
): GradeResult {
  const given = normalize(response);
  const picked = question.options?.includes(response.trim());
  if (!given && !picked) {
    return { score: 0, feedback: "No answer given.", misconception: null };
  }
  switch (question.type) {
    case "mcq": {
      // A listed option must match exactly: "C++" and "C" are the same once punctuation is dropped.
      const ok = picked
        ? response.trim() === question.answer
        : given === normalize(question.answer);
      return ok
        ? { score: 1, feedback: question.explanation || "Correct.", misconception: null }
        : {
            score: 0,
            feedback: `The answer is "${unstop(question.answer)}". ${question.explanation}`.trim(),
            misconception: `Chose "${unstop(response.trim())}" instead of "${unstop(question.answer)}".`,
          };
    }
    case "cloze": {
      const target = normalize(question.answer);
      const ok = given === target || (target.length > 5 && levenshtein(given, target) <= 1);
      return ok
        ? { score: 1, feedback: question.explanation || "Correct.", misconception: null }
        : {
            score: 0,
            feedback: `The missing word is "${question.answer}". ${question.explanation}`.trim(),
            misconception: `Used "${response.trim()}" where "${question.answer}" fits.`,
          };
    }
    case "short":
    case "translate": {
      const expected = question.rubric.length > 0 ? question.rubric : [question.answer];
      const score = Math.round(overlap(expected, response) * 100) / 100;
      const missing = expected.filter((point) => overlap([point], response) < 0.5);
      const passed = score >= PASS_MARK;
      return {
        score,
        feedback: passed
          ? "Covers the key points. Marked offline by key terms, so check the model answer too."
          : `Missing: ${missing.join("; ")}. Marked offline by key terms.`,
        misconception: passed ? null : `Left out ${missing.slice(0, 2).join(" and ")}.`,
      };
    }
  }
}

/** Drop a final full stop so a quoted sentence does not end in `.".` */
const unstop = (text: string) => text.replace(/\.$/, "");

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = temp;
    }
  }
  return prev[b.length]!;
}
