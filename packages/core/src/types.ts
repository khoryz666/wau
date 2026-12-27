/**
 * Domain types shared by the API and the web app.
 *
 * Intent: one vocabulary for the whole product. These are plain data shapes (no behaviour) so the
 * web app can import them without pulling in server code. If a field's meaning changes, change it
 * here first and let the compiler show every place that depends on it.
 */

export type CourseKind = "conceptual" | "language";
export type SourceKind = "notes" | "past_paper";
export type QuestionType = "mcq" | "short" | "cloze" | "translate";
export type ExamKind = "quiz" | "midterm" | "final";
export type ExamStatus = "in_progress" | "submitted" | "abandoned";
export type JobType = "build_course";
export type JobStatus = "queued" | "running" | "done" | "failed";
export type Plan = "free" | "semester" | "monthly";
export type MemoryKind = "misconception" | "strength" | "preference";
export type AiMode = "hosted" | "byok" | "offline";

export interface User {
  id: string;
  email: string;
  displayName: string;
  plan: Plan;
  planExpiresAt: string | null;
  createdAt: string;
}

export interface Course {
  id: string;
  userId: string;
  title: string;
  kind: CourseKind;
  examDate: string | null;
  bigProblem: string | null;
  createdAt: string;
}

export interface SourceFile {
  id: string;
  courseId: string;
  kind: SourceKind;
  filename: string;
  charCount: number;
  pageCount: number | null;
  createdAt: string;
}

export interface Module {
  id: string;
  courseId: string;
  position: number;
  title: string;
  summary: string;
}

export interface Concept {
  id: string;
  courseId: string;
  moduleId: string;
  position: number;
  title: string;
  whyItMatters: string;
  hookQuestion: string;
  sourceRef: string;
  /** How many past papers mention this concept. */
  paperHits: number;
  /** 0..1, derived from paperHits / number of past papers. 0.5 when there are no past papers. */
  weight: number;
}

/** One animated scene in a reel. `visual` tells the player which layout to animate. */
export interface ReelScene {
  headline: string;
  line: string;
  visual: "title" | "contrast" | "steps" | "example" | "question" | "summary";
  /** Optional short items for contrast or steps layouts. */
  items: string[];
}

export interface Bite {
  id: string;
  conceptId: string;
  reel: ReelScene[];
  text: string;
  keyTerms: string[];
  checkQuestionId: string;
  createdAt: string;
}

export interface Question {
  id: string;
  courseId: string;
  conceptId: string;
  type: QuestionType;
  prompt: string;
  /** Only for mcq. */
  options: string[];
  /** For mcq: the exact correct option. For cloze: the missing word. Otherwise a model answer. */
  answer: string;
  /** What a full-mark answer must contain. Used for AI and offline marking. */
  rubric: string[];
  explanation: string;
  flagged: boolean;
}

/** A question as shown to a student during an exam: never includes the answer. */
export type PublicQuestion = Omit<Question, "answer" | "rubric" | "explanation">;

export interface Exam {
  id: string;
  courseId: string;
  kind: ExamKind;
  status: ExamStatus;
  durationMin: number;
  startedAt: string;
  submittedAt: string | null;
  score: number | null;
  maxScore: number;
}

export interface Attempt {
  id: string;
  questionId: string;
  examId: string | null;
  response: string;
  /** 0..1 */
  score: number;
  correct: boolean;
  feedback: string;
  misconception: string | null;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  courseId: string;
  conceptId: string | null;
  kind: MemoryKind;
  text: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface ConceptProgress {
  conceptId: string;
  /** 0..1 */
  mastery: number;
  ease: number;
  intervalDays: number;
  reps: number;
  lapses: number;
  dueAt: string | null;
  studiedAt: string | null;
}

export interface Job {
  id: string;
  courseId: string;
  type: JobType;
  status: JobStatus;
  /** 0..1 */
  progress: number;
  message: string;
  error: string | null;
}

export interface CreditBalance {
  plan: Plan;
  allowance: number;
  spent: number;
  remaining: number;
  resetsAt: string;
}
