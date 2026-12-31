/**
 * Demo backend: the same interface as the HTTP client, running entirely in the browser.
 *
 * Intent: a clickable prototype that needs no server, for design reviews, usability tests and
 * sharing on a phone. It is only bundled when VITE_DEMO=true. It reuses the real domain logic from
 * @wau/core (offline generator, normalizers, weighting, scheduler, planner, local marking), so the
 * learning behaviour matches the product; storage is one JSON blob in localStorage. It does not
 * enforce credits (offline mode is free) and accepts only text and Markdown uploads.
 *
 * Keep it a thin mirror of apps/api/src/services. Product rules belong in @wau/core, not here.
 */
import {
  canGradeLocally,
  describeHits,
  EXAM_FORMAT,
  findExcerpt,
  gradeLocally,
  newProgress,
  normalizeBite,
  normalizeCourseMap,
  normalizeQuestion,
  OfflineGenerator,
  PASS_MARK,
  planSession,
  review as reviewProgress,
  applyTeachback,
  weighConcepts,
  daysUntil,
  localDate,
  nextReset,
  WEEKLY_ALLOWANCE,
  BUILD_LIMIT,
  MASTERED,
  type Attempt,
  type Bite,
  type Concept,
  type ConceptProgress,
  type Course,
  type Exam,
  type ExamKind,
  type Job,
  type MemoryEntry,
  type Module,
  type PublicQuestion,
  type Question,
  type QuestionDraft,
  type SessionLength,
  type SourceFile,
  type SourceKind,
  type User,
} from "@wau/core";
import notesMd from "../../../../examples/marketing/notes.md?raw";
import paper2024 from "../../../../examples/marketing/past-paper-2024.md?raw";
import paper2023 from "../../../../examples/marketing/past-paper-2023.md?raw";
import type { Api, CourseDetail, ExamResults, ExamView } from "./api";
import { ApiError } from "./errors";

interface StoredFile extends SourceFile {
  text: string;
}
interface StoredConcept extends Concept {
  excerpt: string;
  keyTerms: string[];
}
interface State {
  user: User | null;
  signedIn: boolean;
  courses: Course[];
  files: StoredFile[];
  modules: Module[];
  concepts: StoredConcept[];
  bites: Bite[];
  questions: Question[];
  attempts: (Attempt & { conceptId: string })[];
  progress: ConceptProgress[];
  memory: MemoryEntry[];
  exams: Exam[];
  examItems: { examId: string; questionId: string; draft: string }[];
  jobs: Job[];
  shares: Record<string, string>;
}

const KEY = "wau.demo.v1";
const gen = new OfflineGenerator();
const empty = (): State => ({
  user: null,
  signedIn: false,
  courses: [],
  files: [],
  modules: [],
  concepts: [],
  bites: [],
  questions: [],
  attempts: [],
  progress: [],
  memory: [],
  exams: [],
  examItems: [],
  jobs: [],
  shares: {},
});

function load(): State {
  try {
    return { ...empty(), ...(JSON.parse(localStorage.getItem(KEY) ?? "null") as State | null) };
  } catch {
    return empty();
  }
}
let state = load();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage can be unavailable (private mode, sandboxed frames). The demo keeps working in memory.
  }
};
const id = () => crypto.randomUUID();
const now = () => new Date();
const delay = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const notFound = (what: string) => new ApiError(404, "not_found", `${what} was not found.`);

function me(): User {
  if (!state.signedIn || !state.user)
    throw new ApiError(401, "unauthorized", "Please sign in again.");
  return state.user;
}

function course(courseId: string): Course {
  me();
  const c = state.courses.find((x) => x.id === courseId);
  if (!c) throw notFound("Course");
  return c;
}

function concept(conceptId: string): StoredConcept {
  const c = state.concepts.find((x) => x.id === conceptId);
  if (!c) throw notFound("Concept");
  return c;
}

function publicQ(q: Question): PublicQuestion {
  const { answer: _a, rubric: _r, explanation: _e, ...rest } = q;
  return rest;
}

function memoryFor(courseId: string) {
  const open = state.memory.filter((m) => m.courseId === courseId && !m.resolvedAt);
  return {
    misconceptions: open
      .filter((m) => m.kind === "misconception")
      .map((m) => m.text)
      .slice(0, 8),
    strengths: open
      .filter((m) => m.kind === "strength")
      .map((m) => m.text)
      .slice(0, 5),
    preferences: [],
  };
}

function ctx(c: Course) {
  return {
    title: c.title,
    kind: c.kind,
    bigProblem: c.bigProblem ?? "",
    notes: state.files
      .filter((f) => f.courseId === c.id && f.kind === "notes")
      .map((f) => f.text)
      .join("\n\n"),
    memory: memoryFor(c.id),
  };
}

function addQuestion(courseId: string, conceptId: string, d: QuestionDraft): Question {
  const q: Question = {
    id: id(),
    courseId,
    conceptId,
    type: d.type,
    prompt: d.prompt,
    options: d.options,
    answer: d.answer,
    rubric: d.rubric,
    explanation: d.explanation,
    flagged: false,
  };
  state.questions.push(q);
  return q;
}

function getProgress(conceptId: string): ConceptProgress {
  return state.progress.find((p) => p.conceptId === conceptId) ?? newProgress(conceptId);
}
function putProgress(p: ConceptProgress, c: StoredConcept, before: ConceptProgress) {
  state.progress = [...state.progress.filter((x) => x.conceptId !== p.conceptId), p];
  if (before.mastery < MASTERED && p.mastery >= MASTERED)
    addMemory(c.courseId, c.id, "strength", `Solid on ${c.title}.`);
}
function addMemory(
  courseId: string,
  conceptId: string | null,
  kind: MemoryEntry["kind"],
  text: string,
) {
  if (state.memory.some((m) => m.courseId === courseId && m.text === text && !m.resolvedAt)) return;
  state.memory.push({
    id: id(),
    courseId,
    conceptId,
    kind,
    text,
    createdAt: now().toISOString(),
    resolvedAt: null,
  });
}

function record(
  q: Question,
  response: string,
  grade: { score: number; feedback: string; misconception: string | null },
  examId: string | null,
) {
  const c = concept(q.conceptId);
  const crs = course(c.courseId);
  const correct = grade.score >= PASS_MARK;
  const attempt = {
    id: id(),
    questionId: q.id,
    examId,
    response,
    score: grade.score,
    correct,
    feedback: grade.feedback,
    misconception: grade.misconception,
    createdAt: now().toISOString(),
    conceptId: c.id,
  };
  state.attempts.push(attempt);
  const before = getProgress(c.id);
  const after = reviewProgress(before, {
    correct,
    score: grade.score,
    now: now(),
    examDate: crs.examDate,
  });
  putProgress(after, c, before);
  if (correct) {
    for (const m of state.memory.filter(
      (m) => m.conceptId === c.id && m.kind === "misconception" && !m.resolvedAt,
    )) {
      const later = state.attempts.filter(
        (a) => a.conceptId === c.id && a.correct && a.createdAt > m.createdAt,
      ).length;
      if (later >= 2) m.resolvedAt = now().toISOString();
    }
  } else if (grade.misconception)
    addMemory(crs.id, c.id, "misconception", `${c.title}: ${grade.misconception}`);
  return { attempt, mastery: after.mastery };
}

function detail(courseId: string): CourseDetail {
  const c = course(courseId);
  const files = state.files.filter((f) => f.courseId === courseId).map(({ text: _t, ...f }) => f);
  const paperCount =
    files.filter((f) => f.kind === "past_paper").length ||
    Math.max(0, ...state.concepts.filter((k) => k.courseId === courseId).map((k) => k.paperHits));
  return {
    course: c,
    files,
    paperCount,
    job: state.jobs.filter((j) => j.courseId === courseId).at(-1) ?? null,
    shareCode: Object.entries(state.shares).find(([, v]) => v === courseId)?.[0] ?? null,
    modules: state.modules
      .filter((m) => m.courseId === courseId)
      .sort((a, b) => a.position - b.position)
      .map((m) => ({
        ...m,
        concepts: state.concepts
          .filter((k) => k.moduleId === m.id)
          .sort((a, b) => a.position - b.position)
          .map(({ excerpt: _e, keyTerms: _k, ...k }) => {
            const p = state.progress.find((x) => x.conceptId === k.id);
            return {
              ...k,
              mastery: p?.mastery ?? 0,
              studied: Boolean(p?.studiedAt),
              hitsLabel: describeHits(k.paperHits, paperCount),
            };
          }),
      })),
  };
}

async function build(courseId: string): Promise<Job> {
  const c = course(courseId);
  const notes = state.files.filter((f) => f.courseId === courseId && f.kind === "notes");
  const papers = state.files.filter((f) => f.courseId === courseId && f.kind === "past_paper");
  if (notes.length === 0)
    throw new ApiError(400, "bad_request", "Add at least one lecture notes file first.");
  const draft = normalizeCourseMap(
    await gen.buildCourseMap({ title: c.title, kind: c.kind, notes, pastPapers: papers }),
  );
  const flat = draft.modules.flatMap((m) => m.concepts);
  const weights = weighConcepts(
    flat,
    papers.map((p) => p.text),
  );
  const allNotes = notes.map((n) => n.text).join("\n\n");
  const oldModules = state.modules.filter((m) => m.courseId === courseId).map((m) => m.id);
  state.modules = state.modules.filter((m) => !oldModules.includes(m.id));
  state.concepts = state.concepts.filter((k) => k.courseId !== courseId);
  c.bigProblem = draft.bigProblem;
  let i = 0;
  draft.modules.forEach((m, mi) => {
    const moduleId = id();
    state.modules.push({
      id: moduleId,
      courseId,
      position: mi,
      title: m.title,
      summary: m.summary,
    });
    for (const k of m.concepts) {
      const w = weights[i]!;
      state.concepts.push({
        id: id(),
        courseId,
        moduleId,
        position: i,
        title: k.title,
        whyItMatters: k.whyItMatters,
        hookQuestion: k.hookQuestion,
        sourceRef: k.sourceRef,
        paperHits: w.paperHits,
        weight: w.weight,
        excerpt: findExcerpt(allNotes, `${k.sourceRef} ${k.title} ${k.keyTerms.join(" ")}`),
        keyTerms: k.keyTerms,
      });
      i++;
    }
  });
  const job: Job = {
    id: id(),
    courseId,
    type: "build_course",
    status: "done",
    progress: 1,
    message: `Your map has ${draft.modules.length} modules and ${flat.length} concepts`,
    error: null,
  };
  state.jobs.push(job);
  save();
  return job;
}

async function addFile(
  courseId: string,
  file: File | { name: string; text: string },
  kind: SourceKind,
): Promise<SourceFile> {
  course(courseId);
  const name = file.name;
  if (!/\.(md|txt|markdown)$/i.test(name))
    throw new ApiError(
      415,
      "unsupported_type",
      "The demo reads TXT and Markdown files. The full app also reads PDF and DOCX.",
    );
  const text =
    "text" in file && typeof file.text === "string" ? file.text : await (file as File).text();
  if (text.replace(/\s/g, "").length < 200)
    throw new ApiError(422, "no_text", "This file has too little text to study from.");
  const f: StoredFile = {
    id: id(),
    courseId,
    kind,
    filename: name,
    charCount: text.length,
    pageCount: null,
    createdAt: now().toISOString(),
    text,
  };
  state.files.push(f);
  save();
  const { text: _t, ...rest } = f;
  return rest;
}

function examView(examId: string): ExamView {
  const exam = state.exams.find((e) => e.id === examId);
  if (!exam) throw notFound("Exam");
  const items = state.examItems
    .filter((i) => i.examId === examId)
    .map((i) => ({
      question: publicQ(state.questions.find((q) => q.id === i.questionId)!),
      draft: i.draft,
    }));
  return {
    exam,
    courseTitle: course(exam.courseId).title,
    endsAt: new Date(new Date(exam.startedAt).getTime() + exam.durationMin * 60_000).toISOString(),
    now: now().toISOString(),
    items,
  };
}

function results(examId: string): ExamResults {
  const exam = state.exams.find((e) => e.id === examId);
  if (!exam) throw notFound("Exam");
  const items = state.examItems
    .filter((i) => i.examId === examId)
    .map((i) => {
      const question = state.questions.find((q) => q.id === i.questionId)!;
      const attempt =
        state.attempts.find((a) => a.examId === examId && a.questionId === question.id) ?? null;
      return { question, conceptTitle: concept(question.conceptId).title, attempt };
    });
  return { exam, courseTitle: course(exam.courseId).title, items };
}

function nextConcept(c: StoredConcept): string | null {
  const studied = new Set(state.progress.filter((p) => p.studiedAt).map((p) => p.conceptId));
  const rest = state.concepts
    .filter((k) => k.courseId === c.courseId && k.id !== c.id && !studied.has(k.id))
    .sort(
      (a, b) =>
        Number(a.position < c.position) - Number(b.position < c.position) ||
        a.position - b.position,
    );
  return rest[0]?.id ?? null;
}

export const demoApi: Api = {
  async signUp(email, _password, displayName) {
    state = {
      ...empty(),
      user: {
        id: id(),
        email: email.trim().toLowerCase(),
        displayName,
        plan: "free",
        planExpiresAt: null,
        createdAt: now().toISOString(),
      },
      signedIn: true,
    };
    save();
    return { user: state.user! };
  },
  async signIn(email) {
    if (!state.user || state.user.email !== email.trim().toLowerCase())
      throw new ApiError(401, "bad_credentials", "That email and password do not match.");
    state.signedIn = true;
    save();
    return { user: state.user };
  },
  async signOut() {
    state.signedIn = false;
    save();
    return { ok: true };
  },
  async me() {
    const user = me();
    return {
      user,
      usage: {
        plan: user.plan,
        credits: {
          allowance: WEEKLY_ALLOWANCE.free,
          spent: 0,
          remaining: WEEKLY_ALLOWANCE.free,
          resetsAt: nextReset(now()).toISOString(),
        },
        builds: {
          limit: BUILD_LIMIT.free.count,
          used: 0,
          remaining: BUILD_LIMIT.free.count,
          windowDays: BUILD_LIMIT.free.windowDays,
        },
      },
      ai: { mode: "offline", label: "Offline draft mode", key: null },
    };
  },
  async deleteAccount() {
    state = empty();
    save();
    return { ok: true };
  },
  async saveKey() {
    throw new ApiError(400, "demo", "The demo runs offline, so it cannot use an AI key.");
  },
  async deleteKey() {
    return { ok: true };
  },
  async memory() {
    me();
    return {
      entries: [...state.memory]
        .sort(
          (a, b) =>
            Number(Boolean(a.resolvedAt)) - Number(Boolean(b.resolvedAt)) ||
            b.createdAt.localeCompare(a.createdAt),
        )
        .map((m) => ({
          ...m,
          courseTitle: course(m.courseId).title,
          conceptTitle: m.conceptId
            ? (state.concepts.find((k) => k.id === m.conceptId)?.title ?? null)
            : null,
        })),
    };
  },
  async deleteMemory(memoryId) {
    state.memory = state.memory.filter((m) => m.id !== memoryId);
    save();
    return { ok: true };
  },
  async today(minutes) {
    me();
    const t = now();
    const studiedQ = new Set(
      state.questions
        .filter((q) => !q.flagged && (q.type === "mcq" || q.type === "cloze"))
        .map((q) => q.conceptId),
    );
    const items = planSession(
      state.concepts.map((k) => {
        const c = course(k.courseId);
        return {
          conceptId: k.id,
          courseId: k.courseId,
          title: k.title,
          courseTitle: c.title,
          weight: k.weight,
          paperHits: k.paperHits,
          order: k.position,
          hasQuestion: studiedQ.has(k.id),
          progress: state.progress.find((p) => p.conceptId === k.id) ?? null,
          examDate: c.examDate,
        };
      }),
      minutes as SessionLength,
      t,
    );
    const upcoming = state.courses
      .filter((c) => c.examDate && c.examDate >= localDate(t))
      .sort((a, b) => a.examDate!.localeCompare(b.examDate!))[0];
    return {
      minutes,
      items,
      nextExam: upcoming
        ? {
            courseTitle: upcoming.title,
            date: upcoming.examDate!,
            daysLeft: daysUntil(upcoming.examDate!, t),
          }
        : null,
      courseCount: state.courses.length,
      conceptCount: state.concepts.length,
    };
  },
  async courses() {
    me();
    return {
      courses: state.courses.map((c) => {
        const ks = state.concepts.filter((k) => k.courseId === c.id);
        const mastered = ks.filter(
          (k) => (state.progress.find((p) => p.conceptId === k.id)?.mastery ?? 0) >= MASTERED,
        ).length;
        return { ...c, conceptCount: ks.length, masteredCount: mastered, hasMap: ks.length > 0 };
      }),
    };
  },
  async createCourse(title, kind, examDate) {
    const user = me();
    const c: Course = {
      id: id(),
      userId: user.id,
      title,
      kind,
      examDate,
      bigProblem: null,
      createdAt: now().toISOString(),
    };
    state.courses.unshift(c);
    save();
    return { course: c };
  },
  async createExampleCourse() {
    const examDate = localDate(new Date(Date.now() + 21 * 86_400_000));
    const { course: c } = await demoApi.createCourse(
      "Principles of Marketing (sample)",
      "conceptual",
      examDate,
    );
    await addFile(c.id, { name: "notes.md", text: notesMd }, "notes");
    await addFile(c.id, { name: "past-paper-2024.md", text: paper2024 }, "past_paper");
    await addFile(c.id, { name: "past-paper-2023.md", text: paper2023 }, "past_paper");
    return { course: c };
  },
  async joinCourse(code) {
    const sourceId = state.shares[code.trim().toUpperCase()];
    if (!sourceId) throw notFound("A course with that code");
    throw new ApiError(
      400,
      "demo",
      "Joining works between accounts, which the demo does not have.",
    );
  },
  async course(courseId) {
    return detail(courseId);
  },
  async deleteCourse(courseId) {
    state.courses = state.courses.filter((c) => c.id !== courseId);
    const ks = new Set(state.concepts.filter((k) => k.courseId === courseId).map((k) => k.id));
    state.concepts = state.concepts.filter((k) => !ks.has(k.id));
    state.modules = state.modules.filter((m) => m.courseId !== courseId);
    state.files = state.files.filter((f) => f.courseId !== courseId);
    state.memory = state.memory.filter((m) => m.courseId !== courseId);
    state.progress = state.progress.filter((p) => !ks.has(p.conceptId));
    save();
    return { ok: true };
  },
  async uploadFile(courseId, file, kind) {
    return { file: await addFile(courseId, file, kind) };
  },
  async removeFile(courseId, fileId) {
    state.files = state.files.filter((f) => !(f.id === fileId && f.courseId === courseId));
    save();
    return { ok: true };
  },
  async build(courseId) {
    await delay(900);
    return { job: await build(courseId) };
  },
  async job(jobId) {
    const job = state.jobs.find((j) => j.id === jobId);
    if (!job) throw notFound("Job");
    return { job };
  },
  async share(courseId) {
    course(courseId);
    const existing = Object.entries(state.shares).find(([, v]) => v === courseId)?.[0];
    if (existing) return { code: existing };
    const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    const code = Array.from(
      crypto.getRandomValues(new Uint8Array(6)),
      (b) => alphabet[b % alphabet.length],
    ).join("");
    state.shares[code] = courseId;
    save();
    return { code };
  },
  exportUrl(courseId) {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            ...detail(courseId),
            bites: state.bites,
            questions: state.questions.filter((q) => q.courseId === courseId),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    return URL.createObjectURL(blob);
  },
  async bite(conceptId) {
    const k = concept(conceptId);
    const c = course(k.courseId);
    let bite = state.bites.find((b) => b.conceptId === conceptId);
    if (!bite) {
      await delay(500);
      const neighbours = state.concepts
        .filter((x) => x.courseId === c.id && x.id !== k.id)
        .map((x) => x.title);
      const draft = normalizeBite(
        await gen.writeBite({
          course: ctx(c),
          concept: { title: k.title, whyItMatters: k.whyItMatters, excerpt: k.excerpt },
          neighbours,
        }),
      );
      const check = addQuestion(c.id, k.id, draft.check);
      bite = {
        id: id(),
        conceptId,
        reel: draft.reel,
        text: draft.text,
        keyTerms: draft.keyTerms,
        checkQuestionId: check.id,
        createdAt: now().toISOString(),
      };
      state.bites.push(bite);
      save();
    }
    const { excerpt: _e, keyTerms: _k, ...plain } = k;
    return {
      concept: plain,
      courseTitle: c.title,
      bite,
      check: publicQ(state.questions.find((q) => q.id === bite!.checkQuestionId)!),
      next: nextConcept(k),
    };
  },
  async flagBite(conceptId) {
    const bite = state.bites.find((b) => b.conceptId === conceptId);
    if (bite) {
      state.bites = state.bites.filter((b) => b.id !== bite.id);
      const q = state.questions.find((x) => x.id === bite.checkQuestionId);
      if (q) q.flagged = true;
      save();
    }
    return { ok: true };
  },
  async review(conceptId) {
    const k = concept(conceptId);
    const q = state.questions
      .filter((x) => x.conceptId === conceptId && !x.flagged && canGradeLocally(x))
      .sort((a, b) => lastTry(a.id).localeCompare(lastTry(b.id)))[0];
    if (!q) throw notFound("A review question for this concept");
    const { excerpt: _e, keyTerms: _k, ...plain } = k;
    return { concept: plain, courseTitle: course(k.courseId).title, question: publicQ(q) };
  },
  async answer(questionId, response) {
    const q = state.questions.find((x) => x.id === questionId);
    if (!q) throw notFound("Question");
    const grade = gradeLocally(q, response);
    const { attempt, mastery } = record(q, response, grade, null);
    save();
    return {
      ...grade,
      attemptId: attempt.id,
      correct: attempt.correct,
      answer: q.answer,
      explanation: q.explanation,
      mastery,
    };
  },
  async flagQuestion(questionId) {
    const q = state.questions.find((x) => x.id === questionId);
    if (q) q.flagged = true;
    save();
    return { ok: true };
  },
  async teachback(conceptId, explanation) {
    const k = concept(conceptId);
    const c = course(k.courseId);
    await delay(400);
    const result = await gen.checkTeachback({
      course: ctx(c),
      concept: { title: k.title, whyItMatters: k.whyItMatters, excerpt: k.excerpt },
      explanation,
    });
    const before = getProgress(k.id);
    const after = applyTeachback(before, result.score);
    putProgress(after, k, before);
    if (result.score < 6 && result.missing.length)
      addMemory(
        c.id,
        k.id,
        "misconception",
        `${k.title}: explanation missed ${result.missing.slice(0, 3).join(", ")}.`,
      );
    save();
    return { ...result, mastery: after.mastery };
  },
  async fix(attemptId) {
    const a = state.attempts.find((x) => x.id === attemptId);
    if (!a) throw notFound("Answer");
    const q = state.questions.find((x) => x.id === a.questionId)!;
    const k = concept(q.conceptId);
    const c = course(k.courseId);
    await delay(400);
    const fix = await gen.fixMisconception({
      course: ctx(c),
      concept: { title: k.title, whyItMatters: k.whyItMatters, excerpt: k.excerpt },
      misconception:
        a.misconception ??
        (a.response.trim() ? `Answered "${a.response}".` : "You left this one blank."),
    });
    const nq = addQuestion(c.id, k.id, normalizeQuestion(fix.question));
    save();
    return {
      conceptId: k.id,
      conceptTitle: k.title,
      explanation: fix.explanation,
      question: publicQ(nq),
    };
  },
  async exams(courseId) {
    return {
      exams: state.exams
        .filter((e) => e.courseId === courseId)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    };
  },
  async createExam(courseId, kind: ExamKind) {
    const c = course(courseId);
    if (state.exams.some((e) => e.courseId === courseId && e.status === "in_progress"))
      throw new ApiError(
        409,
        "exam_in_progress",
        "You have an unfinished exam for this course. Resume or abandon it first.",
      );
    await delay(700);
    const ranked = state.concepts
      .filter((k) => k.courseId === courseId)
      .map((k) => ({ k, p: k.weight * (1.2 - getProgress(k.id).mastery) }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 10)
      .map((r) => r.k);
    const format = EXAM_FORMAT[kind];
    const drafts = await gen.writeQuestions({
      course: ctx(c),
      concepts: ranked.map((k) => ({
        title: k.title,
        whyItMatters: k.whyItMatters,
        excerpt: k.excerpt,
      })),
      count: format.questions,
      types:
        kind === "quiz"
          ? ["mcq", "mcq", "short", "mcq", "short"]
          : ["mcq", "short", "mcq", "short", "mcq"],
      styleSample: "",
    });
    const exam: Exam = {
      id: id(),
      courseId,
      kind,
      status: "in_progress",
      durationMin: format.minutes,
      startedAt: now().toISOString(),
      submittedAt: null,
      score: null,
      maxScore: drafts.length,
    };
    state.exams.push(exam);
    for (const d of drafts) {
      const q = addQuestion(
        courseId,
        ranked[Math.max(0, Math.min(d.conceptIndex, ranked.length - 1))]!.id,
        normalizeQuestion(d),
      );
      state.examItems.push({ examId: exam.id, questionId: q.id, draft: "" });
    }
    save();
    return examView(exam.id);
  },
  async exam(examId) {
    return examView(examId);
  },
  async saveDraft(examId, questionId, response) {
    const item = state.examItems.find((i) => i.examId === examId && i.questionId === questionId);
    if (item) item.draft = response;
    save();
    return { ok: true };
  },
  async submitExam(examId, answers) {
    const exam = state.exams.find((e) => e.id === examId);
    if (!exam) throw notFound("Exam");
    if (exam.status !== "submitted") {
      await delay(600);
      let total = 0;
      for (const item of state.examItems.filter((i) => i.examId === examId)) {
        const q = state.questions.find((x) => x.id === item.questionId)!;
        const response = answers[q.id] ?? item.draft;
        const grade = gradeLocally(q, response);
        record(q, response, grade, examId);
        total += grade.score;
      }
      exam.status = "submitted";
      exam.submittedAt = now().toISOString();
      exam.score = Math.round(total * 10) / 10;
      save();
    }
    return results(examId);
  },
  async abandonExam(examId) {
    const exam = state.exams.find((e) => e.id === examId);
    if (exam) exam.status = "abandoned";
    save();
    return { ok: true };
  },
  async results(examId) {
    return results(examId);
  },
};

function lastTry(questionId: string): string {
  return (
    state.attempts
      .filter((a) => a.questionId === questionId)
      .map((a) => a.createdAt)
      .sort()
      .at(-1) ?? ""
  );
}
