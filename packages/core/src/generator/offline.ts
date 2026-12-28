/**
 * Offline draft generator (NFR-07).
 *
 * Intent: Wau must run end to end with no AI key, for development, tests and demos. This
 * generator builds everything from the structure and sentences of the student's own notes using
 * simple, deterministic rules. It is honest about being rough: it never invents facts, it only
 * rearranges what the notes say. Quality comes from the AI generator; this one guarantees the
 * product works and the pipeline is testable.
 */
import { clampWords, stableShuffle } from "../schemas.js";
import type {
  BiteDraft,
  CourseMapDraft,
  FixResult,
  GradeResult,
  QuestionDraft,
  TeachbackResult,
} from "../schemas.js";
import { gradeLocally, PASS_MARK } from "../grading.js";
import { keywords, overlap, sections, sentences, terms, wordCount, type Section } from "../text.js";
import type {
  BuildMapInput,
  ConceptContext,
  FixInput,
  Generator,
  GradeInput,
  TeachbackInput,
  WriteBiteInput,
  WriteQuestionsInput,
} from "./types.js";

const HOOKS = [
  (t: string) => `What would go wrong if nobody understood ${t}?`,
  (t: string) => `Why do you think ${t} keeps showing up in exams?`,
  (t: string) => `Where have you already seen ${t} in real life?`,
  (t: string) => `What is the one idea behind ${t}?`,
];

export class OfflineGenerator implements Generator {
  readonly label = "offline";

  async buildCourseMap(input: BuildMapInput): Promise<CourseMapDraft> {
    const notes = input.notes.map((n) => n.text).join("\n\n");
    const secs = sections(notes).filter((s) => s.heading || s.body.length > 40);
    const modules = groupIntoModules(secs);
    return {
      bigProblem: bigProblemOf(input.title, notes),
      modules: modules.map((m, mi) => ({
        title: m.title,
        summary: clampWords(sentences(m.intro)[0] ?? `Part ${mi + 1} of ${input.title}.`, 25),
        concepts: m.concepts.map((c, ci) => ({
          title: c.heading,
          whyItMatters: clampWords(
            sentences(c.body)[0] ?? `${c.heading} is a building block of ${m.title}.`,
            25,
          ),
          hookQuestion:
            input.kind === "language"
              ? `How would you use "${c.heading}" in a sentence of your own?`
              : HOOKS[(mi + ci) % HOOKS.length]!(c.heading),
          sourceRef: c.heading,
          keyTerms: keywords(`${c.heading} ${c.body}`, 5),
        })),
      })),
    };
  }

  async writeBite(input: WriteBiteInput): Promise<BiteDraft> {
    const { concept, course } = input;
    const facts = factsOf(concept.excerpt);
    // The title scene already says why it matters; content scenes use the other sentences.
    const fresh = facts.filter((f) => f !== concept.whyItMatters);
    const scenes = fresh.slice(0, 3).map((s, i) => ({
      headline: clampWords(s.replace(/[.!?]$/, ""), 6),
      line: s,
      visual: (i === 1 && input.neighbours.length > 0 ? "contrast" : "example") as
        "contrast" | "example",
      items: i === 1 ? [concept.title, input.neighbours[0] ?? ""].filter(Boolean) : [],
    }));
    const summary = facts.at(-1) ?? concept.whyItMatters;
    return {
      reel: [
        { headline: concept.title, line: concept.whyItMatters, visual: "title", items: [] },
        ...scenes,
        { headline: "In one line", line: summary, visual: "summary", items: [] },
      ],
      text: facts.join(" ") || concept.whyItMatters,
      keyTerms: keywords(bodyOf(concept.excerpt), 5),
      check: mcqFor(
        concept,
        0,
        input.neighbours.map(
          (n) => `It is mainly about ${n.toLowerCase()}, not ${concept.title.toLowerCase()}.`,
        ),
        course.kind === "language",
      ),
    };
  }

  async writeQuestions(input: WriteQuestionsInput): Promise<QuestionDraft[]> {
    const out: QuestionDraft[] = [];
    for (let i = 0; i < input.count; i++) {
      const index = i % input.concepts.length;
      const concept = input.concepts[index]!;
      const type = input.types[i % input.types.length]!;
      // Each return to a concept uses its next fact. Bites use the first one, so start at the second.
      const variant = 1 + Math.floor(i / input.concepts.length);
      // Distractors are real sentences about other concepts: plausible, but they describe something else.
      const others = input.concepts
        .filter((c) => c.title !== concept.title)
        .map((c) => factsOf(c.excerpt)[0])
        .filter((f): f is string => Boolean(f));
      if (type === "mcq") out.push(mcqFor(concept, index, others, false, variant));
      else if (type === "cloze") out.push(clozeFor(concept, index, variant));
      else out.push(shortFor(concept, index, type));
    }
    // Short notes run out of facts. A shorter exam is better than the same question twice.
    const seen = new Set<string>();
    return out.filter((q) => {
      const key = JSON.stringify([q.prompt, q.answer]);
      return !seen.has(key) && Boolean(seen.add(key));
    });
  }

  async gradeAnswer(input: GradeInput): Promise<GradeResult> {
    return gradeLocally({ ...input.question, explanation: "" }, input.response);
  }

  async checkTeachback(input: TeachbackInput): Promise<TeachbackResult> {
    const points = keywords(bodyOf(input.concept.excerpt), 6);
    const missing = points.filter((p) => overlap([p], input.explanation) === 0);
    const score = Math.round(((points.length - missing.length) / Math.max(1, points.length)) * 10);
    return {
      score,
      missing,
      feedback:
        score >= PASS_MARK * 10
          ? "You covered the main terms. Checked offline by key terms only."
          : "Try again and use the key terms from the notes. Checked offline by key terms only.",
    };
  }

  async fixMisconception(input: FixInput): Promise<FixResult> {
    const facts = factsOf(input.concept.excerpt).slice(0, 3).join(" ");
    return {
      explanation: `${input.misconception} Here is what your notes say: ${facts}`,
      question: mcqFor(input.concept, 0, [], false, 7),
    };
  }
}

// ---------- helpers ----------

/** An excerpt starts with its heading line (see findExcerpt). Drop it so it never joins a sentence. */
function bodyOf(excerpt: string): string {
  const [first = "", ...rest] = excerpt.split("\n");
  const looksLikeHeading = first.length < 90 && !/[.!?:]$/.test(first.trim()) && rest.length > 0;
  return (looksLikeHeading ? rest.join("\n") : excerpt).trim();
}

function factsOf(excerpt: string): string[] {
  return sentences(bodyOf(excerpt)).filter((s) => wordCount(s) >= 5);
}

interface ModuleGroup {
  title: string;
  intro: string;
  concepts: Section[];
}

/** Level-1 headings become modules and deeper headings their concepts. Flat notes get chunked. */
function groupIntoModules(secs: Section[]): ModuleGroup[] {
  const minLevel = Math.min(...secs.filter((s) => s.heading).map((s) => s.level), 99);
  const hasHierarchy = secs.some((s) => s.heading && s.level > minLevel);
  const groups: ModuleGroup[] = [];

  if (hasHierarchy) {
    for (const s of secs) {
      if (s.heading && s.level === minLevel) {
        groups.push({ title: s.heading, intro: s.body, concepts: [] });
      } else if (s.heading && groups.length > 0) {
        groups[groups.length - 1]!.concepts.push(s);
      }
    }
    // A top-level heading with no sub-headings is usually a document title or preface when other
    // modules do have sub-headings. Drop it rather than making a one-concept module out of it.
    const withChildren = groups.filter((g) => g.concepts.length > 0).length;
    for (const g of groups) {
      if (g.concepts.length === 0 && g.intro && withChildren < 2) {
        g.concepts.push({ heading: g.title, level: minLevel + 1, body: g.intro });
      }
    }
  } else {
    // Flat list of sections: chunk into modules of up to four concepts each.
    const usable = secs.filter((s) => s.heading);
    const fallback = usable.length > 0 ? usable : paragraphSections(secs);
    for (let i = 0; i < fallback.length; i += 4) {
      const chunk = fallback.slice(i, i + 4);
      groups.push({ title: chunk[0]!.heading, intro: chunk[0]!.body, concepts: chunk });
    }
  }
  return groups.filter((g) => g.concepts.length > 0).slice(0, 8);
}

/** Notes with no headings at all: name each paragraph after its strongest keywords. */
function paragraphSections(secs: Section[]): Section[] {
  const text = secs.map((s) => s.body).join("\n\n");
  return text
    .split(/\n\s*\n/)
    .filter((p) => p.trim().length > 60)
    .slice(0, 24)
    .map((p) => ({
      heading: keywords(p, 2).join(" and ") || "Key idea",
      level: 2,
      body: p.trim(),
    }));
}

function bigProblemOf(title: string, notes: string): string {
  // Search section bodies only, so a heading is never glued onto the first sentence.
  const bodies = sections(notes.slice(0, 6000))
    .map((s) => s.body)
    .join("\n\n");
  const purpose = sentences(bodies).find((s) =>
    /\b(aim|goal|purpose|study of|is about|concerned with|helps us|explains)\b/i.test(s),
  );
  return purpose ? clampWords(purpose, 35) : `What ${title} explains, and how to use it well.`;
}

/** Multiple choice: the correct option is a sentence about the concept; distractors describe other things. */
function mcqFor(
  concept: ConceptContext,
  conceptIndex: number,
  distractorPool: string[],
  language: boolean,
  variant = 0,
): QuestionDraft {
  const facts = factsOf(concept.excerpt);
  const correct = clampWords(
    facts[variant % Math.max(1, facts.length)] ?? concept.whyItMatters,
    22,
  );
  const distractors = distractorPool
    .map((d) => clampWords(d, 22))
    .filter((d) => d !== correct)
    .slice(0, 3);
  const fallback = [
    "It only applies in rare edge cases.",
    "It is the opposite of what the notes describe.",
    "It has no effect on outcomes.",
  ];
  while (distractors.length < 3) distractors.push(fallback[distractors.length]!);
  return {
    conceptIndex,
    type: "mcq",
    prompt: language
      ? `Which sentence matches "${concept.title}" in your notes?`
      : `Which statement describes ${concept.title}?`,
    options: stableShuffle([correct, ...distractors], concept.title + variant),
    answer: correct,
    rubric: keywords(correct, 3),
    explanation: concept.whyItMatters,
  };
}

/** Cloze: blank the strongest keyword in a sentence from the excerpt. */
function clozeFor(concept: ConceptContext, conceptIndex: number, variant: number): QuestionDraft {
  const facts = factsOf(concept.excerpt).filter((s) => wordCount(s) >= 6);
  const sentence = facts[variant % Math.max(1, facts.length)] ?? `${concept.title} matters.`;
  const target =
    keywords(sentence, 4).find((k) => terms(k).length > 0 && sentence.includes(k)) ??
    sentence.split(" ")[0]!;
  return {
    conceptIndex,
    type: "cloze",
    prompt: `Fill the gap: ${sentence.replace(target, "_____")}`,
    options: [],
    answer: target,
    rubric: [target],
    explanation: sentence,
  };
}

function shortFor(
  concept: ConceptContext,
  conceptIndex: number,
  type: "short" | "translate",
): QuestionDraft {
  const points = keywords(bodyOf(concept.excerpt), 4);
  return {
    conceptIndex,
    type,
    prompt:
      type === "translate"
        ? `Translate and explain the key sentence about "${concept.title}" from your notes.`
        : `Explain ${concept.title} and why it matters. Use an example.`,
    options: [],
    answer: factsOf(concept.excerpt).slice(0, 2).join(" "),
    rubric: points,
    explanation: concept.whyItMatters,
  };
}
