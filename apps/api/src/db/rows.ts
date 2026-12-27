/**
 * Row mappers: database rows (snake_case, JSON in TEXT columns) to domain objects.
 *
 * Intent: the only place that knows column names and JSON encodings. Services work with domain
 * types from @wau/core.
 */
import type {
  Attempt,
  Bite,
  Concept,
  ConceptProgress,
  Course,
  Exam,
  Job,
  MemoryEntry,
  Module,
  Question,
  SourceFile,
  User,
} from "@wau/core";

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come untyped from SQLite */
type Row = Record<string, any>;

export const toUser = (r: Row): User => ({
  id: r.id,
  email: r.email,
  displayName: r.display_name,
  plan: r.plan,
  planExpiresAt: r.plan_expires_at,
  createdAt: r.created_at,
});

export const toCourse = (r: Row): Course => ({
  id: r.id,
  userId: r.user_id,
  title: r.title,
  kind: r.kind,
  examDate: r.exam_date,
  bigProblem: r.big_problem,
  createdAt: r.created_at,
});

export const toSourceFile = (r: Row): SourceFile => ({
  id: r.id,
  courseId: r.course_id,
  kind: r.kind,
  filename: r.filename,
  charCount: r.char_count,
  pageCount: r.page_count,
  createdAt: r.created_at,
});

export const toModule = (r: Row): Module => ({
  id: r.id,
  courseId: r.course_id,
  position: r.position,
  title: r.title,
  summary: r.summary,
});

export const toConcept = (r: Row): Concept => ({
  id: r.id,
  courseId: r.course_id,
  moduleId: r.module_id,
  position: r.position,
  title: r.title,
  whyItMatters: r.why_it_matters,
  hookQuestion: r.hook_question,
  sourceRef: r.source_ref,
  paperHits: r.paper_hits,
  weight: r.weight,
});

export const toQuestion = (r: Row): Question => ({
  id: r.id,
  courseId: r.course_id,
  conceptId: r.concept_id,
  type: r.type,
  prompt: r.prompt,
  options: JSON.parse(r.options),
  answer: r.answer,
  rubric: JSON.parse(r.rubric),
  explanation: r.explanation,
  flagged: Boolean(r.flagged),
});

export const toBite = (r: Row): Bite => ({
  id: r.id,
  conceptId: r.concept_id,
  reel: JSON.parse(r.reel),
  text: r.text,
  keyTerms: JSON.parse(r.key_terms),
  checkQuestionId: r.check_question_id,
  createdAt: r.created_at,
});

export const toExam = (r: Row): Exam => ({
  id: r.id,
  courseId: r.course_id,
  kind: r.kind,
  status: r.status,
  durationMin: r.duration_min,
  startedAt: r.started_at,
  submittedAt: r.submitted_at,
  score: r.score,
  maxScore: r.max_score,
});

export const toAttempt = (r: Row): Attempt => ({
  id: r.id,
  questionId: r.question_id,
  examId: r.exam_id,
  response: r.response,
  score: r.score,
  correct: Boolean(r.correct),
  feedback: r.feedback,
  misconception: r.misconception,
  createdAt: r.created_at,
});

export const toMemory = (r: Row): MemoryEntry => ({
  id: r.id,
  courseId: r.course_id,
  conceptId: r.concept_id,
  kind: r.kind,
  text: r.text,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
});

export const toProgress = (r: Row): ConceptProgress => ({
  conceptId: r.concept_id,
  mastery: r.mastery,
  ease: r.ease,
  intervalDays: r.interval_days,
  reps: r.reps,
  lapses: r.lapses,
  dueAt: r.due_at,
  studiedAt: r.studied_at,
});

export const toJob = (r: Row): Job => ({
  id: r.id,
  courseId: r.course_id,
  type: r.type,
  status: r.status,
  progress: r.progress,
  message: r.message,
  error: r.error,
});

/** Strip answer fields before a question goes to the browser during an exam or review. */
export function publicQuestion(q: Question) {
  const { answer: _a, rubric: _r, explanation: _e, ...rest } = q;
  return rest;
}
