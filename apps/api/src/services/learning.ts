/**
 * Bites, recall checks, teach-back, fixes and flags (FR-30 to FR-41, FR-55, FR-38).
 *
 * Intent: this is where "the student does the thinking" is enforced on the server.
 * - A bite's check question is sent without its answer; the answer only comes back after the
 *   student submits a response.
 * - Bites are generated once and stored (FR-30), so reopening is instant and free.
 * - Every answer updates spaced review state and learner memory in the same place, so the two
 *   cannot drift apart.
 */
import {
  canGradeLocally,
  gradeLocally,
  normalizeBite,
  normalizeGrade,
  normalizeQuestion,
  normalizeTeachback,
  PASS_MARK,
  type AiMode,
  type Bite,
  type Concept,
  type ConceptContext,
  type Course,
  type GradeResult,
  type Question,
  type QuestionDraft,
  type User,
} from "@wau/core";
import type { Deps } from "../context.js";
import { publicQuestion, toBite, toConcept, toQuestion } from "../db/rows.js";
import { badRequest, notFound } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { once } from "../lib/once.js";
import { courseContext, ownedCourse } from "./courses.js";
import { addMemory, resolveMisconceptions } from "./memory.js";
import { recordRecall, recordTeachback } from "./progress.js";
import { spend } from "./usage.js";

const TEACHBACK_WEAK = 6;

/** SQL test on a question `q`: it belongs to an exam the student is still taking. */
export const IN_LIVE_EXAM = `EXISTS (SELECT 1 FROM exam_items i JOIN exams e ON e.id = i.exam_id
  WHERE i.question_id = q.id AND e.status = 'in_progress')`;

// ---------- lookups with ownership checks ----------

export function ownedConcept(
  deps: Deps,
  userId: string,
  conceptId: string,
): { concept: Concept; course: Course; excerpt: string } {
  const row = deps.db
    .prepare(
      "SELECT k.* FROM concepts k JOIN courses c ON c.id = k.course_id WHERE k.id = ? AND c.user_id = ?",
    )
    .get(conceptId, userId) as Record<string, unknown> | undefined;
  if (!row) throw notFound("Concept");
  return {
    concept: toConcept(row),
    course: ownedCourse(deps, userId, row.course_id as string),
    excerpt: row.source_excerpt as string,
  };
}

export function ownedQuestion(deps: Deps, userId: string, questionId: string): Question {
  const row = deps.db
    .prepare(
      "SELECT q.* FROM questions q JOIN courses c ON c.id = q.course_id WHERE q.id = ? AND c.user_id = ?",
    )
    .get(questionId, userId);
  if (!row) throw notFound("Question");
  return toQuestion(row as Record<string, unknown>);
}

export function conceptContext(concept: Concept, excerpt: string): ConceptContext {
  return { title: concept.title, whyItMatters: concept.whyItMatters, excerpt };
}

export function insertQuestion(
  deps: Deps,
  courseId: string,
  conceptId: string,
  q: QuestionDraft,
  origin: "bite" | "exam" | "fix",
  mode: AiMode,
): Question {
  const id = newId();
  deps.db
    .prepare(
      `INSERT INTO questions (id, course_id, concept_id, type, prompt, options, answer, rubric, explanation, origin, hosted, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      courseId,
      conceptId,
      q.type,
      q.prompt,
      JSON.stringify(q.options),
      q.answer,
      JSON.stringify(q.rubric),
      q.explanation,
      origin,
      mode === "hosted" ? 1 : 0,
      deps.now().toISOString(),
    );
  return toQuestion(
    deps.db.prepare("SELECT * FROM questions WHERE id = ?").get(id) as Record<string, unknown>,
  );
}

// ---------- bites ----------

const writingBites = new Map<string, Promise<Bite>>();

export async function getOrCreateBite(deps: Deps, user: User, conceptId: string) {
  const { concept, course } = ownedConcept(deps, user.id, conceptId);
  const bite =
    findBite(deps, conceptId) ??
    (await once(writingBites, conceptId, () => writeBite(deps, user, conceptId)));
  const check = ownedQuestion(deps, user.id, bite.checkQuestionId);
  return {
    concept,
    courseTitle: course.title,
    bite,
    check: publicQuestion(check),
    next: nextConceptId(deps, user.id, concept),
  };
}

async function writeBite(deps: Deps, user: User, conceptId: string): Promise<Bite> {
  const { concept, course, excerpt } = ownedConcept(deps, user.id, conceptId);
  const ai = deps.aiFor(user.id);
  const neighbours = (
    deps.db
      .prepare("SELECT title FROM concepts WHERE course_id = ? AND id != ? ORDER BY position")
      .all(course.id, conceptId) as { title: string }[]
  ).map((r) => r.title);
  const draft = await spend(deps, user, "bite", ai.mode, async () =>
    normalizeBite(
      await ai.generator.writeBite({
        course: courseContext(deps, user.id, course),
        concept: conceptContext(concept, excerpt),
        neighbours,
      }),
    ),
  );
  deps.db.transaction(() => {
    ownedConcept(deps, user.id, conceptId); // It may have been deleted while the AI was writing.
    const check = insertQuestion(
      deps,
      course.id,
      conceptId,
      { ...draft.check, conceptIndex: 0 },
      "bite",
      ai.mode,
    );
    deps.db
      .prepare(
        "INSERT INTO bites (id, concept_id, reel, text, key_terms, check_question_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        newId(),
        conceptId,
        JSON.stringify(draft.reel),
        draft.text,
        JSON.stringify(draft.keyTerms),
        check.id,
        deps.now().toISOString(),
      );
  })();
  return findBite(deps, conceptId)!;
}

function findBite(deps: Deps, conceptId: string): Bite | null {
  const row = deps.db.prepare("SELECT * FROM bites WHERE concept_id = ?").get(conceptId);
  return row ? toBite(row as Record<string, unknown>) : null;
}

/** Next unstudied concept in map order (FR-37), or null when the course is done. */
function nextConceptId(deps: Deps, userId: string, concept: Concept): string | null {
  const row = deps.db
    .prepare(
      `SELECT k.id FROM concepts k LEFT JOIN concept_progress p ON p.concept_id = k.id AND p.user_id = ?
       WHERE k.course_id = ? AND k.id != ? AND p.studied_at IS NULL
       ORDER BY (k.position < ?) , k.position LIMIT 1`,
    )
    .get(userId, concept.courseId, concept.id, concept.position) as { id: string } | undefined;
  return row?.id ?? null;
}

// ---------- answering ----------

export interface AnswerResult extends GradeResult {
  attemptId: string;
  correct: boolean;
  answer: string;
  explanation: string;
  mastery: number;
}

const answering = new Map<string, Promise<AnswerResult>>();

/** Mark one answer outside an exam (bite checks, reviews, fix questions) and update progress and memory. */
export async function answerQuestion(
  deps: Deps,
  user: User,
  questionId: string,
  response: string,
): Promise<AnswerResult> {
  const question = ownedQuestion(deps, user.id, questionId);
  const { concept, course, excerpt } = ownedConcept(deps, user.id, question.conceptId);
  const live = deps.db
    .prepare(`SELECT 1 FROM questions q WHERE q.id = ? AND ${IN_LIVE_EXAM}`)
    .get(questionId);
  if (live) throw badRequest("This question is in an exam you have not finished.");
  return once(answering, questionId, async () => {
    // The price of a bite or fix covers AI marking once. Later tries are marked locally, so
    // answering the same question in a loop cannot run up an unlimited bill (NFR-11).
    const answered = deps.db
      .prepare("SELECT 1 FROM attempts WHERE question_id = ? LIMIT 1")
      .get(questionId);
    const grade =
      answered && deps.aiFor(user.id).mode === "hosted"
        ? gradeLocally(question, response)
        : await gradeOne(deps, user, course, concept, excerpt, question, response);
    return deps.db.transaction(() =>
      recordAnswer(deps, user, course, concept, question, response, grade, null),
    )();
  });
}

function paidWithCredits(deps: Deps, questionId: string): boolean {
  const row = deps.db.prepare("SELECT hosted FROM questions WHERE id = ?").get(questionId) as
    { hosted: number } | undefined;
  return row?.hosted === 1;
}

export async function gradeOne(
  deps: Deps,
  user: User,
  course: Course,
  concept: Concept,
  excerpt: string,
  question: Question,
  response: string,
): Promise<GradeResult> {
  if (canGradeLocally(question) || !response.trim()) return gradeLocally(question, response);
  const ai = deps.aiFor(user.id);
  // Marking is part of the price of a question. One written with the student's own key, or copied
  // from a shared map, was never paid for with credits.
  if (ai.mode === "hosted" && !paidWithCredits(deps, question.id))
    return gradeLocally(question, response);
  return normalizeGrade(
    await ai.generator.gradeAnswer({
      course: courseContext(deps, user.id, course),
      concept: conceptContext(concept, excerpt),
      question,
      response,
    }),
  );
}

export function recordAnswer(
  deps: Deps,
  user: User,
  course: Course,
  concept: Concept,
  question: Question,
  response: string,
  grade: GradeResult,
  examId: string | null,
): AnswerResult {
  const correct = grade.score >= PASS_MARK;
  const attemptId = newId();
  deps.db
    .prepare(
      "INSERT INTO attempts (id, user_id, question_id, exam_id, response, score, correct, feedback, misconception, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      attemptId,
      user.id,
      question.id,
      examId,
      response,
      grade.score,
      correct ? 1 : 0,
      grade.feedback,
      grade.misconception,
      deps.now().toISOString(),
    );

  const target = {
    userId: user.id,
    courseId: course.id,
    conceptId: concept.id,
    conceptTitle: concept.title,
    examDate: course.examDate,
  };
  const progress = recordRecall(deps, target, correct, grade.score);
  if (correct) resolveMisconceptions(deps, user.id, concept.id);
  else if (grade.misconception)
    addMemory(
      deps,
      user.id,
      course.id,
      concept.id,
      "misconception",
      `${concept.title}: ${grade.misconception}`,
    );

  return {
    ...grade,
    attemptId,
    correct,
    answer: question.answer,
    explanation: question.explanation,
    mastery: progress.mastery,
  };
}

// ---------- teach-back ----------

export async function teachBack(deps: Deps, user: User, conceptId: string, explanation: string) {
  const { concept, course, excerpt } = ownedConcept(deps, user.id, conceptId);
  const ai = deps.aiFor(user.id);
  const result = await spend(deps, user, "teachback", ai.mode, async () =>
    normalizeTeachback(
      await ai.generator.checkTeachback({
        course: courseContext(deps, user.id, course),
        concept: conceptContext(concept, excerpt),
        explanation,
      }),
    ),
  );
  deps.db
    .prepare(
      "INSERT INTO teachbacks (id, user_id, concept_id, explanation, score, missing, feedback, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(
      newId(),
      user.id,
      conceptId,
      explanation,
      result.score,
      JSON.stringify(result.missing),
      result.feedback,
      deps.now().toISOString(),
    );
  const progress = recordTeachback(
    deps,
    {
      userId: user.id,
      courseId: course.id,
      conceptId,
      conceptTitle: concept.title,
      examDate: course.examDate,
    },
    result.score,
  );
  if (result.score < TEACHBACK_WEAK && result.missing.length > 0) {
    addMemory(
      deps,
      user.id,
      course.id,
      conceptId,
      "misconception",
      `${concept.title}: explanation missed ${result.missing.slice(0, 3).join(", ")}.`,
    );
  }
  return { ...result, mastery: progress.mastery };
}

// ---------- fix ----------

const fixing = new Map<string, Promise<Fix>>();
type Fix = { explanation: string; questionId: string };

export async function fixAttempt(deps: Deps, user: User, attemptId: string) {
  const row = deps.db
    .prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?")
    .get(attemptId, user.id) as Record<string, string | null> | undefined;
  if (!row) throw notFound("Answer");
  const question = ownedQuestion(deps, user.id, row.question_id!);
  const { concept, course, excerpt } = ownedConcept(deps, user.id, question.conceptId);
  const fix =
    unusedFix(deps, row.fix ?? null) ??
    (await once(fixing, attemptId, async () => {
      const ai = deps.aiFor(user.id);
      const misconception =
        row.misconception ||
        (row.response?.trim()
          ? `Answered "${row.response}" to: ${question.prompt}`
          : `Left this blank: ${question.prompt}`);
      const draft = await spend(deps, user, "fix", ai.mode, () =>
        ai.generator.fixMisconception({
          course: courseContext(deps, user.id, course),
          concept: conceptContext(concept, excerpt),
          misconception,
        }),
      );
      return deps.db.transaction(() => {
        const fresh = normalizeQuestion({ ...draft.question, conceptIndex: 0 });
        const saved: Fix = {
          explanation: draft.explanation.trim(),
          questionId: insertQuestion(deps, course.id, concept.id, fresh, "fix", ai.mode).id,
        };
        deps.db
          .prepare("UPDATE attempts SET fix = ? WHERE id = ?")
          .run(JSON.stringify(saved), attemptId);
        return saved;
      })();
    }));
  return {
    conceptId: concept.id,
    conceptTitle: concept.title,
    explanation: fix.explanation,
    question: publicQuestion(ownedQuestion(deps, user.id, fix.questionId)),
  };
}

/** A fix already paid for whose question is still unanswered, so reloading the page is free. */
function unusedFix(deps: Deps, stored: string | null): Fix | null {
  if (!stored) return null;
  const fix = JSON.parse(stored) as Fix;
  const waiting = deps.db
    .prepare(
      "SELECT 1 FROM questions q WHERE q.id = ? AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.question_id = q.id)",
    )
    .get(fix.questionId);
  return waiting ? fix : null;
}

// ---------- review (no AI, no credits: FR-72) ----------

/** Pick a locally markable, unflagged question for a concept, least recently attempted first. */
export function reviewQuestion(deps: Deps, userId: string, conceptId: string) {
  const { concept, course } = ownedConcept(deps, userId, conceptId);
  const row = deps.db
    .prepare(
      `SELECT q.*, (SELECT MAX(a.created_at) FROM attempts a WHERE a.question_id = q.id AND a.user_id = ?) AS last
       FROM questions q WHERE q.concept_id = ? AND q.flagged = 0 AND q.type IN ('mcq','cloze') AND NOT ${IN_LIVE_EXAM}
       ORDER BY last IS NOT NULL, last LIMIT 1`,
    )
    .get(userId, conceptId);
  if (!row) throw notFound("A review question for this concept");
  return {
    concept,
    courseTitle: course.title,
    question: publicQuestion(toQuestion(row as Record<string, unknown>)),
  };
}

// ---------- flags (FR-38) ----------

export function flagQuestion(deps: Deps, userId: string, questionId: string): void {
  ownedQuestion(deps, userId, questionId);
  deps.db.prepare("UPDATE questions SET flagged = 1 WHERE id = ?").run(questionId);
}

/** Flagging a bite removes it so the next open writes a fresh one. Its check question is flagged too. */
export function flagBite(deps: Deps, userId: string, conceptId: string): void {
  ownedConcept(deps, userId, conceptId);
  const bite = findBite(deps, conceptId);
  if (!bite) throw notFound("Bite");
  deps.db.transaction(() => {
    deps.db.prepare("DELETE FROM bites WHERE id = ?").run(bite.id);
    deps.db.prepare("UPDATE questions SET flagged = 1 WHERE id = ?").run(bite.checkQuestionId);
  })();
}
