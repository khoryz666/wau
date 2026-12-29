/**
 * Mock quizzes and exams (FR-50 to FR-57).
 *
 * Intent:
 * - Questions are generated fresh in the style of the course's past papers and aimed at the
 *   concepts that matter most for this student: high exam weight and low mastery (FR-51).
 * - The price is charged when the exam is created and includes marking, so nothing costs extra
 *   mid-exam (FR-81).
 * - Answers are saved as drafts while the student works, so an exam can be resumed (FR-57).
 * - Submission marks everything, then runs each answer through the same progress and memory
 *   updates as any other answer.
 */
import {
  EXAM_FORMAT,
  normalizeQuestion,
  type CourseKind,
  type ExamKind,
  type QuestionType,
  type User,
} from "@wau/core";
import type { Deps } from "../context.js";
import { publicQuestion, toAttempt, toConcept, toExam, toQuestion } from "../db/rows.js";
import { badRequest, HttpError, notFound } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { once } from "../lib/once.js";
import { courseContext, ownedCourse, sourceTexts } from "./courses.js";
import { conceptContext, gradeOne, insertQuestion, recordAnswer } from "./learning.js";
import { spend } from "./usage.js";

const STYLE_SAMPLE_CHARS = 6000;
/** How many concepts an exam draws from, so questions stay focused. */
const MAX_EXAM_CONCEPTS = 10;

/** Question mix per course type; repeated in order to reach the question count. */
function typesFor(kind: CourseKind, exam: ExamKind): QuestionType[] {
  if (kind === "language") return ["mcq", "cloze", "translate", "cloze", "short"];
  return exam === "quiz"
    ? ["mcq", "mcq", "short", "mcq", "short"]
    : ["mcq", "short", "mcq", "short", "mcq"];
}

const creating = new Map<string, Promise<ReturnType<typeof getExam>>>();

export async function createExam(deps: Deps, user: User, courseId: string, kind: ExamKind) {
  ownedCourse(deps, user.id, courseId);
  return once(creating, courseId, () => writeExam(deps, user, courseId, kind));
}

async function writeExam(deps: Deps, user: User, courseId: string, kind: ExamKind) {
  const course = ownedCourse(deps, user.id, courseId);
  const active = deps.db
    .prepare("SELECT id FROM exams WHERE course_id = ? AND status = 'in_progress'")
    .get(courseId) as { id: string } | undefined;
  if (active) {
    throw new HttpError(
      409,
      "You have an unfinished exam for this course. Resume or abandon it first.",
      "exam_in_progress",
    );
  }
  const rows = deps.db
    .prepare(
      `SELECT k.*, COALESCE(p.mastery, 0) AS mastery FROM concepts k
       LEFT JOIN concept_progress p ON p.concept_id = k.id AND p.user_id = ?
       WHERE k.course_id = ?`,
    )
    .all(user.id, courseId) as Record<string, unknown>[];
  if (rows.length === 0) throw badRequest("Build the course map first.");

  // Priority: exam weight, raised for concepts the student has not mastered.
  const ranked = rows
    .map((r) => ({
      concept: toConcept(r),
      excerpt: r.source_excerpt as string,
      priority: (r.weight as number) * (1.2 - (r.mastery as number)),
    }))
    .sort((a, b) => b.priority - a.priority || a.concept.position - b.concept.position)
    .slice(0, MAX_EXAM_CONCEPTS);

  const format = EXAM_FORMAT[kind];
  const ai = deps.aiFor(user.id);
  const styleSample = sourceTexts(deps, courseId, "past_paper")
    .map((p) => p.text)
    .join("\n\n")
    .slice(0, STYLE_SAMPLE_CHARS);
  const examId = newId();
  const drafts = await spend(deps, user, kind, ai.mode, async () => {
    const written = await ai.generator.writeQuestions({
      course: courseContext(deps, user.id, course),
      concepts: ranked.map((r) => conceptContext(r.concept, r.excerpt)),
      count: format.questions,
      types: typesFor(course.kind, kind),
      styleSample,
    });
    if (written.length === 0)
      throw new HttpError(502, "No questions came back. Please try again.", "no_questions");
    return written;
  });
  deps.db.transaction(() => {
    ownedCourse(deps, user.id, courseId); // It may have been deleted while the AI was writing.
    deps.db
      .prepare(
        "INSERT INTO exams (id, course_id, kind, status, duration_min, started_at, max_score) VALUES (?, ?, ?, 'in_progress', ?, ?, ?)",
      )
      .run(
        examId,
        courseId,
        kind,
        format.minutes,
        deps.now().toISOString(),
        Math.min(drafts.length, format.questions),
      );
    drafts.slice(0, format.questions).forEach((d, i) => {
      const target = ranked[Math.min(Math.max(0, d.conceptIndex), ranked.length - 1)]!;
      const q = insertQuestion(
        deps,
        courseId,
        target.concept.id,
        normalizeQuestion(d),
        "exam",
        ai.mode,
      );
      deps.db
        .prepare("INSERT INTO exam_items (exam_id, question_id, position) VALUES (?, ?, ?)")
        .run(examId, q.id, i);
    });
  })();
  return getExam(deps, user.id, examId);
}

function ownedExam(deps: Deps, userId: string, examId: string) {
  const row = deps.db
    .prepare(
      "SELECT e.* FROM exams e JOIN courses c ON c.id = e.course_id WHERE e.id = ? AND c.user_id = ?",
    )
    .get(examId, userId);
  if (!row) throw notFound("Exam");
  return toExam(row as Record<string, unknown>);
}

function examItems(deps: Deps, examId: string) {
  return deps.db
    .prepare(
      "SELECT q.*, i.draft_response FROM exam_items i JOIN questions q ON q.id = i.question_id WHERE i.exam_id = ? ORDER BY i.position",
    )
    .all(examId) as Record<string, unknown>[];
}

/** The exam as the student sees it while taking it: questions without answers, plus saved drafts. */
export function getExam(deps: Deps, userId: string, examId: string) {
  const exam = ownedExam(deps, userId, examId);
  const course = ownedCourse(deps, userId, exam.courseId);
  const items = examItems(deps, examId).map((r) => ({
    question: publicQuestion(toQuestion(r)),
    draft: r.draft_response as string,
  }));
  const endsAt = new Date(
    new Date(exam.startedAt).getTime() + exam.durationMin * 60_000,
  ).toISOString();
  // `now` lets the browser count down correctly when its own clock is wrong.
  return { exam, courseTitle: course.title, endsAt, now: deps.now().toISOString(), items };
}

export function saveDraft(
  deps: Deps,
  userId: string,
  examId: string,
  questionId: string,
  response: string,
): void {
  const exam = ownedExam(deps, userId, examId);
  if (exam.status !== "in_progress") throw badRequest("This exam is already finished.");
  const result = deps.db
    .prepare("UPDATE exam_items SET draft_response = ? WHERE exam_id = ? AND question_id = ?")
    .run(response.slice(0, 5000), examId, questionId);
  if (result.changes === 0) throw notFound("Question in this exam");
}

const submitting = new Map<string, Promise<ReturnType<typeof examResults>>>();

export async function submitExam(
  deps: Deps,
  user: User,
  examId: string,
  answers: Record<string, string> = {},
) {
  ownedExam(deps, user.id, examId);
  return once(submitting, examId, () => markExam(deps, user, examId, answers));
}

async function markExam(deps: Deps, user: User, examId: string, answers: Record<string, string>) {
  const exam = ownedExam(deps, user.id, examId);
  if (exam.status === "submitted") return examResults(deps, user.id, examId);
  if (exam.status === "abandoned") throw badRequest("This exam was abandoned.");
  const course = ownedCourse(deps, user.id, exam.courseId);

  const items = examItems(deps, examId);
  // Mark answers in parallel: AI marking is the slow part and items are independent.
  const marked = await Promise.all(
    items.map(async (r) => {
      const question = toQuestion(r);
      const response = (answers[question.id] ?? (r.draft_response as string) ?? "").slice(0, 5000);
      const conceptRow = deps.db
        .prepare("SELECT * FROM concepts WHERE id = ?")
        .get(question.conceptId) as Record<string, unknown>;
      const concept = toConcept(conceptRow);
      const grade = await gradeOne(
        deps,
        user,
        course,
        concept,
        conceptRow.source_excerpt as string,
        question,
        response,
      );
      return { question, concept, response, grade };
    }),
  );

  let total = 0;
  deps.db.transaction(() => {
    // The student may have abandoned the exam in another tab while it was being marked.
    if (ownedExam(deps, user.id, examId).status !== "in_progress")
      throw badRequest("This exam is already finished.");
    for (const m of marked) {
      recordAnswer(deps, user, course, m.concept, m.question, m.response, m.grade, examId);
      total += m.grade.score;
    }
    deps.db
      .prepare("UPDATE exams SET status = 'submitted', submitted_at = ?, score = ? WHERE id = ?")
      .run(deps.now().toISOString(), Math.round(total * 10) / 10, examId);
  })();
  return examResults(deps, user.id, examId);
}

export function abandonExam(deps: Deps, userId: string, examId: string): void {
  const exam = ownedExam(deps, userId, examId);
  if (exam.status !== "in_progress") throw badRequest("This exam is already finished.");
  deps.db.prepare("UPDATE exams SET status = 'abandoned' WHERE id = ?").run(examId);
}

export function examResults(deps: Deps, userId: string, examId: string) {
  const exam = ownedExam(deps, userId, examId);
  if (exam.status !== "submitted") throw badRequest("Submit the exam to see results.");
  const course = ownedCourse(deps, userId, exam.courseId);
  const items = examItems(deps, examId).map((r) => {
    const question = toQuestion(r);
    const attemptRow = deps.db
      .prepare("SELECT * FROM attempts WHERE exam_id = ? AND question_id = ?")
      .get(examId, question.id);
    const concept = deps.db
      .prepare("SELECT title FROM concepts WHERE id = ?")
      .get(question.conceptId) as { title: string };
    return {
      question,
      conceptTitle: concept.title,
      attempt: attemptRow ? toAttempt(attemptRow as Record<string, unknown>) : null,
    };
  });
  return { exam, courseTitle: course.title, items };
}

export function listExams(deps: Deps, userId: string, courseId: string) {
  ownedCourse(deps, userId, courseId);
  return (
    deps.db
      .prepare("SELECT * FROM exams WHERE course_id = ? ORDER BY started_at DESC")
      .all(courseId) as Record<string, unknown>[]
  ).map(toExam);
}
