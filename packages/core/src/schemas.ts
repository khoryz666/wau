/**
 * Schemas for everything a generator returns, plus normalizers that enforce product limits.
 *
 * Intent: AI output is untrusted (NFR-04). The schemas are deliberately loose about lengths so a
 * slightly long answer from the model is trimmed instead of throwing away a whole generation. The
 * `normalize*` functions are where product rules live (headline <= 8 words, text <= 120 words, and
 * so on). Both generators (AI and offline) pass through the same normalizers, so the rest of the
 * app can rely on the limits no matter where content came from.
 */
import { z } from "zod";

export const ReelSceneDraft = z.object({
  headline: z.string(),
  line: z.string(),
  visual: z.enum(["title", "contrast", "steps", "example", "question", "summary"]),
  items: z.array(z.string()),
});

export const ConceptDraft = z.object({
  title: z.string(),
  whyItMatters: z.string(),
  hookQuestion: z.string(),
  sourceRef: z.string(),
  keyTerms: z.array(z.string()),
});

export const ModuleDraft = z.object({
  title: z.string(),
  summary: z.string(),
  concepts: z.array(ConceptDraft),
});

export const CourseMapDraft = z.object({
  bigProblem: z.string(),
  modules: z.array(ModuleDraft),
});
export type CourseMapDraft = z.infer<typeof CourseMapDraft>;

export const QuestionDraft = z.object({
  conceptIndex: z.number().int(),
  type: z.enum(["mcq", "short", "cloze", "translate"]),
  prompt: z.string(),
  options: z.array(z.string()),
  answer: z.string(),
  rubric: z.array(z.string()),
  explanation: z.string(),
});
export type QuestionDraft = z.infer<typeof QuestionDraft>;

export const BiteDraft = z.object({
  reel: z.array(ReelSceneDraft),
  text: z.string(),
  keyTerms: z.array(z.string()),
  check: QuestionDraft,
});
export type BiteDraft = z.infer<typeof BiteDraft>;

export const QuestionSetDraft = z.object({ questions: z.array(QuestionDraft) });
export type QuestionSetDraft = z.infer<typeof QuestionSetDraft>;

export const GradeResult = z.object({
  score: z.number(),
  feedback: z.string(),
  misconception: z.string().nullable(),
});
export type GradeResult = z.infer<typeof GradeResult>;

export const TeachbackResult = z.object({
  score: z.number(),
  missing: z.array(z.string()),
  feedback: z.string(),
});
export type TeachbackResult = z.infer<typeof TeachbackResult>;

export const FixResult = z.object({
  explanation: z.string(),
  question: QuestionDraft,
});
export type FixResult = z.infer<typeof FixResult>;

// ---------- normalizers ----------

export const LIMITS = {
  modulesMin: 1,
  modulesMax: 8,
  conceptsPerModuleMax: 8,
  reelScenesMin: 4,
  reelScenesMax: 6,
  headlineWords: 8,
  lineWords: 20,
  textWords: 120,
  mcqOptions: 4,
} as const;

/** Keep the first `max` words; add an ellipsis only when something was cut. */
export function clampWords(text: string, max: number): string {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return words.join(" ");
  return `${words.slice(0, max).join(" ")}...`;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function normalizeCourseMap(draft: CourseMapDraft): CourseMapDraft {
  const modules = draft.modules
    .map((m) => ({
      title: clean(m.title),
      summary: clean(m.summary),
      concepts: m.concepts
        .filter((c) => clean(c.title).length > 0)
        .slice(0, LIMITS.conceptsPerModuleMax)
        .map((c) => ({
          title: clean(c.title),
          whyItMatters: clean(c.whyItMatters),
          hookQuestion: clean(c.hookQuestion),
          sourceRef: clean(c.sourceRef),
          keyTerms: c.keyTerms.map(clean).filter(Boolean).slice(0, 8),
        })),
    }))
    .filter((m) => m.title.length > 0 && m.concepts.length > 0)
    .slice(0, LIMITS.modulesMax);
  return { bigProblem: clean(draft.bigProblem), modules };
}

export function normalizeQuestion(draft: QuestionDraft): QuestionDraft {
  // Without an answer and a choice, a multiple choice question cannot be asked. Ask it openly.
  const choices = new Set(draft.options.map(clean).filter(Boolean));
  const q: QuestionDraft =
    draft.type === "mcq" && (choices.size < 2 || !clean(draft.answer))
      ? { ...draft, type: "short" }
      : draft;
  const options = q.type === "mcq" ? [...choices].slice(0, LIMITS.mcqOptions) : [];
  let answer = clean(q.answer);
  // An mcq whose answer is not one of its options cannot be marked; repair by putting it first.
  if (q.type === "mcq" && !options.includes(answer)) {
    options.splice(Math.min(options.length, LIMITS.mcqOptions - 1), 1);
    options.unshift(answer);
  }
  if (q.type !== "mcq") answer = answer || q.rubric.join("; ");
  const prompt = clean(q.prompt);
  return {
    conceptIndex: q.conceptIndex,
    type: q.type,
    prompt,
    // Stable shuffle so the correct option is not always in the same place.
    options: stableShuffle(options, prompt),
    answer,
    rubric: q.rubric.map(clean).filter(Boolean).slice(0, 6),
    explanation: clean(q.explanation),
  };
}

export function normalizeBite(draft: BiteDraft): BiteDraft {
  let reel = draft.reel.slice(0, LIMITS.reelScenesMax).map((s) => ({
    headline: clampWords(clean(s.headline), LIMITS.headlineWords),
    line: clampWords(clean(s.line), LIMITS.lineWords),
    visual: s.visual,
    items: s.items.map(clean).filter(Boolean).slice(0, 4),
  }));
  // Pad short reels with a summary scene so the player always has at least the minimum.
  while (reel.length < LIMITS.reelScenesMin) {
    reel = [
      ...reel,
      {
        headline: "In one line",
        line: clampWords(clean(draft.text), LIMITS.lineWords),
        visual: "summary",
        items: [],
      },
    ];
  }
  return {
    reel,
    text: clampWords(clean(draft.text), LIMITS.textWords),
    keyTerms: dedupe(draft.keyTerms.map(clean).filter(Boolean)).slice(0, 6),
    check: normalizeQuestion(draft.check),
  };
}

export function normalizeGrade(g: GradeResult): GradeResult {
  return {
    score: clamp01(g.score),
    feedback: clean(g.feedback),
    misconception: g.misconception ? clean(g.misconception) || null : null,
  };
}

export function normalizeTeachback(t: TeachbackResult): TeachbackResult {
  return {
    score: Math.round(Math.min(10, Math.max(0, t.score))),
    missing: t.missing.map(clean).filter(Boolean).slice(0, 5),
    feedback: clean(t.feedback),
  };
}

export const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** Deterministic shuffle: the same items and seed always give the same order (testable, cache friendly). */
export function stableShuffle<T extends string>(items: T[], seed: string): T[] {
  return [...items].sort((a, b) => hash(seed + a) - hash(seed + b));
}

/** Small non-cryptographic string hash (FNV-1a). */
export function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function dedupe(items: string[]): string[] {
  return [...new Set(items)];
}
