/**
 * Typed client for the Wau API.
 *
 * Intent: one place that knows URLs and response shapes. Every failure becomes an ApiError with
 * the server's student-readable message (UX-07), so screens can show `error.message` directly.
 */
import type {
  Attempt,
  Bite,
  Concept,
  Course,
  Exam,
  ExamKind,
  Job,
  MemoryEntry,
  Module,
  PublicQuestion,
  Question,
  SessionItem,
  SourceFile,
  SourceKind,
  User,
} from "@wau/core";
import { ApiError } from "./errors";
import { demoApi } from "@wau/demo";

export { ApiError };

/** Fired on window when the server says the session is over, so the welcome screen can show. */
export const SIGNED_OUT_EVENT = "wau:signed-out";

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["content-type"] = "application/json";
  }
  let res: Response;
  try {
    res = await fetch(`/api${url}`, init);
  } catch {
    throw new ApiError(
      0,
      "offline",
      "You seem to be offline. Check your connection and try again.",
    );
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as {
      error?: { code: string; message: string };
    } | null;
    if (data?.error?.code === "unauthorized") window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new ApiError(
      res.status,
      data?.error?.code ?? "error",
      data?.error?.message ?? "Something went wrong. Please try again.",
    );
  }
  return (await res.json()) as T;
}

// ---------- response shapes ----------

export interface Usage {
  plan: User["plan"];
  credits: { allowance: number; spent: number; remaining: number; resetsAt: string };
  builds: { limit: number; used: number; remaining: number; windowDays: number };
}
export type Provider = "anthropic" | "openai-compatible";
export interface KeyInfo {
  provider: Provider;
  baseUrl: string | null;
  model: string | null;
  last4: string;
}
export interface Me {
  user: User;
  usage: Usage;
  ai: { mode: "hosted" | "byok" | "offline"; label: string; key: KeyInfo | null };
}
export interface CourseSummary extends Course {
  conceptCount: number;
  masteredCount: number;
  hasMap: boolean;
}
export interface ConceptView extends Concept {
  mastery: number;
  studied: boolean;
  hitsLabel: string;
}
export interface CourseDetail {
  course: Course;
  files: SourceFile[];
  modules: (Module & { concepts: ConceptView[] })[];
  paperCount: number;
  job: Job | null;
  shareCode: string | null;
}
export interface BiteResponse {
  concept: Concept;
  courseTitle: string;
  bite: Bite;
  check: PublicQuestion;
  next: string | null;
}
export interface AnswerResult {
  attemptId: string;
  score: number;
  correct: boolean;
  feedback: string;
  misconception: string | null;
  answer: string;
  explanation: string;
  mastery: number;
}
export interface Today {
  minutes: number;
  items: SessionItem[];
  nextExam: { courseTitle: string; date: string; daysLeft: number } | null;
  courseCount: number;
  conceptCount: number;
}
export interface ExamView {
  exam: Exam;
  courseTitle: string;
  endsAt: string;
  /** Server time when this was sent. */
  now: string;
  items: { question: PublicQuestion; draft: string }[];
}
export interface ExamResults {
  exam: Exam;
  courseTitle: string;
  items: { question: Question; conceptTitle: string; attempt: Attempt | null }[];
}
export interface TeachbackResult {
  score: number;
  missing: string[];
  feedback: string;
  mastery: number;
}
export interface FixResponse {
  conceptId: string;
  conceptTitle: string;
  explanation: string;
  question: PublicQuestion;
}
export interface MemoryView extends MemoryEntry {
  courseTitle: string;
  conceptTitle: string | null;
}

// ---------- calls ----------

const httpApi = {
  signUp: (email: string, password: string, displayName: string) =>
    request<{ user: User }>("POST", "/auth/signup", { email, password, displayName }),
  signIn: (email: string, password: string) =>
    request<{ user: User }>("POST", "/auth/signin", { email, password }),
  signOut: () => request<{ ok: true }>("POST", "/auth/signout"),
  me: () => request<Me>("GET", "/me"),
  deleteAccount: () => request<{ ok: true }>("DELETE", "/me"),
  saveKey: (key: {
    provider: Provider;
    apiKey: string;
    baseUrl: string | null;
    model: string | null;
  }) => request<{ key: KeyInfo }>("PUT", "/me/key", key),
  deleteKey: () => request<{ ok: true }>("DELETE", "/me/key"),
  memory: () => request<{ entries: MemoryView[] }>("GET", "/me/memory"),
  deleteMemory: (id: string) => request<{ ok: true }>("DELETE", `/me/memory/${id}`),

  today: (minutes: number) => request<Today>("GET", `/today?minutes=${minutes}`),

  courses: () => request<{ courses: CourseSummary[] }>("GET", "/courses"),
  createCourse: (title: string, kind: Course["kind"], examDate: string | null) =>
    request<{ course: Course }>("POST", "/courses", { title, kind, examDate }),
  createExampleCourse: () => request<{ course: Course }>("POST", "/courses/example"),
  joinCourse: (code: string) => request<{ course: Course }>("POST", "/courses/join", { code }),
  course: (id: string) => request<CourseDetail>("GET", `/courses/${id}`),
  deleteCourse: (id: string) => request<{ ok: true }>("DELETE", `/courses/${id}`),
  uploadFile: (courseId: string, file: File, kind: SourceKind) => {
    const form = new FormData();
    form.set("file", file);
    form.set("kind", kind);
    return request<{ file: SourceFile }>("POST", `/courses/${courseId}/files`, form);
  },
  removeFile: (courseId: string, fileId: string) =>
    request<{ ok: true }>("DELETE", `/courses/${courseId}/files/${fileId}`),
  build: (courseId: string) => request<{ job: Job }>("POST", `/courses/${courseId}/build`),
  job: (id: string) => request<{ job: Job }>("GET", `/jobs/${id}`),
  share: (courseId: string) => request<{ code: string }>("POST", `/courses/${courseId}/share`),
  exportUrl: (courseId: string) => `/api/courses/${courseId}/export`,

  bite: (conceptId: string) => request<BiteResponse>("GET", `/concepts/${conceptId}/bite`),
  flagBite: (conceptId: string) =>
    request<{ ok: true }>("POST", `/concepts/${conceptId}/bite/flag`),
  review: (conceptId: string) =>
    request<{ concept: Concept; courseTitle: string; question: PublicQuestion }>(
      "GET",
      `/concepts/${conceptId}/review`,
    ),
  answer: (questionId: string, response: string) =>
    request<AnswerResult>("POST", `/questions/${questionId}/answer`, { response }),
  flagQuestion: (questionId: string) =>
    request<{ ok: true }>("POST", `/questions/${questionId}/flag`),
  teachback: (conceptId: string, explanation: string) =>
    request<TeachbackResult>("POST", `/concepts/${conceptId}/teachback`, { explanation }),
  fix: (attemptId: string) => request<FixResponse>("POST", `/attempts/${attemptId}/fix`),

  exams: (courseId: string) => request<{ exams: Exam[] }>("GET", `/courses/${courseId}/exams`),
  createExam: (courseId: string, kind: ExamKind) =>
    request<ExamView>("POST", `/courses/${courseId}/exams`, { kind }),
  exam: (id: string) => request<ExamView>("GET", `/exams/${id}`),
  saveDraft: (id: string, questionId: string, response: string) =>
    request<{ ok: true }>("PUT", `/exams/${id}/answers`, { questionId, response }),
  submitExam: (id: string, answers: Record<string, string>) =>
    request<ExamResults>("POST", `/exams/${id}/submit`, { answers }),
  abandonExam: (id: string) => request<{ ok: true }>("POST", `/exams/${id}/abandon`),
  results: (id: string) => request<ExamResults>("GET", `/exams/${id}/results`),
};

export type Api = typeof httpApi;

export const api: Api = import.meta.env.VITE_DEMO === "true" ? demoApi : httpApi;
