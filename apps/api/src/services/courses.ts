/**
 * Courses, their source files, and shared maps (FR-10 to FR-16, FR-23, FR-26, NFR-06).
 *
 * Intent: every read and write goes through `ownedCourse`, which returns 404 for a course that
 * belongs to someone else (404, not 403, so ids cannot be probed). Shared maps copy generated
 * content only; source files never leave the owner's account.
 */
import { z } from "zod";
import {
  describeHits,
  type Concept,
  type ConceptProgress,
  type Course,
  type CourseContext,
  type Job,
  type Module,
  type SourceFile,
  type SourceKind,
} from "@wau/core";
import type { Deps } from "../context.js";
import { toConcept, toCourse, toJob, toModule, toProgress, toSourceFile } from "../db/rows.js";
import { badRequest, HttpError, notFound } from "../lib/errors.js";
import { extractFileText } from "../lib/extract.js";
import { newId, newShareCode } from "../lib/ids.js";
import { memoryForPrompt } from "./memory.js";

export const CreateCourseInput = z.object({
  title: z.string().trim().min(2, "Give the course a name.").max(120),
  kind: z.enum(["conceptual", "language"]),
  examDate: z.string().date("Use a real date like 2027-05-20.").nullable().optional(),
});

export function createCourse(
  deps: Deps,
  userId: string,
  input: z.infer<typeof CreateCourseInput>,
): Course {
  const id = newId();
  deps.db
    .prepare(
      "INSERT INTO courses (id, user_id, title, kind, exam_date, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(id, userId, input.title, input.kind, input.examDate ?? null, deps.now().toISOString());
  return ownedCourse(deps, userId, id);
}

export function ownedCourse(deps: Deps, userId: string, courseId: string): Course {
  const row = deps.db
    .prepare("SELECT * FROM courses WHERE id = ? AND user_id = ?")
    .get(courseId, userId);
  if (!row) throw notFound("Course");
  return toCourse(row as Record<string, unknown>);
}

export interface CourseSummary extends Course {
  conceptCount: number;
  masteredCount: number;
  hasMap: boolean;
}

export function listCourses(deps: Deps, userId: string): CourseSummary[] {
  const rows = deps.db
    .prepare(
      `SELECT c.*,
         (SELECT COUNT(*) FROM concepts k WHERE k.course_id = c.id) AS concept_count,
         (SELECT COUNT(*) FROM concepts k JOIN concept_progress p ON p.concept_id = k.id
            WHERE k.course_id = c.id AND p.user_id = c.user_id AND p.mastery >= 0.8) AS mastered_count
       FROM courses c WHERE c.user_id = ? ORDER BY c.created_at DESC`,
    )
    .all(userId) as Record<string, unknown>[];
  return rows.map((r) => ({
    ...toCourse(r),
    conceptCount: r.concept_count as number,
    masteredCount: r.mastered_count as number,
    hasMap: (r.concept_count as number) > 0,
  }));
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

export function courseDetail(deps: Deps, userId: string, courseId: string): CourseDetail {
  const course = ownedCourse(deps, userId, courseId);
  const files = (
    deps.db
      .prepare("SELECT * FROM source_files WHERE course_id = ? ORDER BY created_at")
      .all(courseId) as Record<string, unknown>[]
  ).map(toSourceFile);
  const paperCount = paperCountFor(deps, courseId);
  const progress = new Map(
    (
      deps.db
        .prepare(
          "SELECT p.* FROM concept_progress p JOIN concepts k ON k.id = p.concept_id WHERE p.user_id = ? AND k.course_id = ?",
        )
        .all(userId, courseId) as Record<string, unknown>[]
    )
      .map(toProgress)
      .map((p: ConceptProgress) => [p.conceptId, p]),
  );
  const concepts = (
    deps.db
      .prepare("SELECT * FROM concepts WHERE course_id = ? ORDER BY position")
      .all(courseId) as Record<string, unknown>[]
  ).map(toConcept);
  const modules = (
    deps.db
      .prepare("SELECT * FROM modules WHERE course_id = ? ORDER BY position")
      .all(courseId) as Record<string, unknown>[]
  ).map(toModule);
  const jobRow = deps.db
    .prepare("SELECT * FROM jobs WHERE course_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(courseId);
  const share = deps.db.prepare("SELECT share_code FROM courses WHERE id = ?").get(courseId) as {
    share_code: string | null;
  };
  return {
    course,
    files,
    paperCount,
    job: jobRow ? toJob(jobRow as Record<string, unknown>) : null,
    shareCode: share.share_code,
    modules: modules.map((m) => ({
      ...m,
      concepts: concepts
        .filter((c) => c.moduleId === m.id)
        .map((c) => {
          const p = progress.get(c.id);
          return {
            ...c,
            mastery: p?.mastery ?? 0,
            studied: Boolean(p?.studiedAt),
            hitsLabel: describeHits(c.paperHits, paperCount),
          };
        }),
    })),
  };
}

export function deleteCourse(deps: Deps, userId: string, courseId: string): void {
  ownedCourse(deps, userId, courseId);
  // Deleting the course deletes its job, and running jobs count against the build cap (NFR-11).
  const building = deps.db
    .prepare("SELECT 1 FROM jobs WHERE course_id = ? AND status IN ('queued','running')")
    .get(courseId);
  if (building)
    throw new HttpError(
      409,
      "The course map is still being built. Delete the course once it is done.",
      "build_running",
    );
  deps.db.prepare("DELETE FROM courses WHERE id = ?").run(courseId);
}

/** Text kept per student across all courses: dozens of full course packs, but not a free disk. */
const MAX_STORED_CHARS = 20_000_000;

/** Students with a file being read: one at a time each, because reading one takes much memory. */
const reading = new Set<string>();

export async function addFile(
  deps: Deps,
  userId: string,
  courseId: string,
  kind: SourceKind,
  filename: string,
  bytes: Uint8Array,
): Promise<SourceFile> {
  ownedCourse(deps, userId, courseId);
  if (reading.has(userId))
    throw new HttpError(
      429,
      "Your last file is still being read. Try again in a minute.",
      "upload_running",
    );
  reading.add(userId);
  const { text, pageCount } = await extractFileText(filename, bytes).finally(() =>
    reading.delete(userId),
  );
  const { stored } = deps.db
    .prepare(
      "SELECT COALESCE(SUM(f.char_count), 0) AS stored FROM source_files f JOIN courses c ON c.id = f.course_id WHERE c.user_id = ?",
    )
    .get(userId) as { stored: number };
  if (stored + text.length > MAX_STORED_CHARS)
    throw new HttpError(
      413,
      "Your account is out of space for files. Remove some you no longer need.",
      "storage_full",
    );
  const id = newId();
  deps.db
    .prepare(
      "INSERT INTO source_files (id, course_id, kind, filename, text, char_count, page_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(id, courseId, kind, filename, text, text.length, pageCount, deps.now().toISOString());
  return toSourceFile(
    deps.db.prepare("SELECT * FROM source_files WHERE id = ?").get(id) as Record<string, unknown>,
  );
}

export function removeFile(deps: Deps, userId: string, courseId: string, fileId: string): void {
  ownedCourse(deps, userId, courseId);
  const result = deps.db
    .prepare("DELETE FROM source_files WHERE id = ? AND course_id = ?")
    .run(fileId, courseId);
  if (result.changes === 0) throw notFound("File");
}

export function sourceTexts(deps: Deps, courseId: string, kind: SourceKind) {
  return deps.db
    .prepare(
      "SELECT filename, text FROM source_files WHERE course_id = ? AND kind = ? ORDER BY created_at",
    )
    .all(courseId, kind) as { filename: string; text: string }[];
}

export function paperCountFor(deps: Deps, courseId: string): number {
  // A course joined from a shared map keeps the paper count it was built with.
  const own = (
    deps.db
      .prepare("SELECT COUNT(*) AS n FROM source_files WHERE course_id = ? AND kind = 'past_paper'")
      .get(courseId) as { n: number }
  ).n;
  if (own > 0) return own;
  const max = deps.db
    .prepare("SELECT MAX(paper_hits) AS m FROM concepts WHERE course_id = ?")
    .get(courseId) as { m: number | null };
  return max.m ?? 0;
}

/**
 * Notes are sent with every AI call, so their length sets its cost. The plans are priced for packs of
 * about 40k tokens (docs/research.md); this allows roughly 100k before cutting off.
 */
export const MAX_NOTES_CHARS = 400_000;

/** Everything a generator needs to know about the course, including the learner memory (FR-62). */
export function courseContext(deps: Deps, userId: string, course: Course): CourseContext {
  const notes = sourceTexts(deps, course.id, "notes")
    .map((n) => n.text)
    .join("\n\n");
  // A joined course has no source files; fall back to the stored concept excerpts.
  const fallback = notes
    ? notes
    : (
        deps.db
          .prepare(
            "SELECT title, source_excerpt FROM concepts WHERE course_id = ? ORDER BY position",
          )
          .all(course.id) as { title: string; source_excerpt: string }[]
      )
        .map((c) => c.source_excerpt)
        .join("\n\n");
  return {
    title: course.title,
    kind: course.kind,
    bigProblem: course.bigProblem ?? "",
    notes: fallback.slice(0, MAX_NOTES_CHARS),
    memory: memoryForPrompt(deps, userId, course.id),
  };
}

// ---------- shared maps (FR-26) ----------

export function shareCourse(deps: Deps, userId: string, courseId: string): string {
  const course = ownedCourse(deps, userId, courseId);
  const count = (
    deps.db.prepare("SELECT COUNT(*) AS n FROM concepts WHERE course_id = ?").get(course.id) as {
      n: number;
    }
  ).n;
  if (count === 0) throw badRequest("Build the course map before sharing it.");
  const existing = deps.db
    .prepare("SELECT share_code FROM courses WHERE id = ?")
    .get(course.id) as { share_code: string | null };
  if (existing.share_code) return existing.share_code;
  for (let i = 0; i < 5; i++) {
    const code = newShareCode();
    try {
      deps.db.prepare("UPDATE courses SET share_code = ? WHERE id = ?").run(code, course.id);
      return code;
    } catch {
      // Unique collision: try another code.
    }
  }
  throw new HttpError(409, "Could not create a share code. Try again.", "share_failed");
}

/** Copy a shared map, its bites and questions into a new course for this student. No source files. */
export function joinSharedCourse(deps: Deps, userId: string, rawCode: string): Course {
  const code = rawCode.trim().toUpperCase();
  const source = deps.db.prepare("SELECT * FROM courses WHERE share_code = ?").get(code) as
    Record<string, unknown> | undefined;
  if (!source) throw notFound("A course with that code");
  const now = deps.now().toISOString();
  const newCourseId = newId();
  const db = deps.db;

  db.transaction(() => {
    db.prepare(
      "INSERT INTO courses (id, user_id, title, kind, exam_date, big_problem, shared_from, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(
      newCourseId,
      userId,
      source.title,
      source.kind,
      source.exam_date,
      source.big_problem,
      source.id,
      now,
    );

    const moduleIds = new Map<string, string>();
    for (const m of db
      .prepare("SELECT * FROM modules WHERE course_id = ?")
      .all(source.id) as Record<string, unknown>[]) {
      const id = newId();
      moduleIds.set(m.id as string, id);
      db.prepare(
        "INSERT INTO modules (id, course_id, position, title, summary) VALUES (?, ?, ?, ?, ?)",
      ).run(id, newCourseId, m.position, m.title, m.summary);
    }
    const conceptIds = new Map<string, string>();
    for (const c of db
      .prepare("SELECT * FROM concepts WHERE course_id = ?")
      .all(source.id) as Record<string, unknown>[]) {
      const id = newId();
      conceptIds.set(c.id as string, id);
      db.prepare(
        `INSERT INTO concepts (id, course_id, module_id, position, title, why_it_matters, hook_question, source_ref, source_excerpt, key_terms, paper_hits, weight)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        newCourseId,
        moduleIds.get(c.module_id as string),
        c.position,
        c.title,
        c.why_it_matters,
        c.hook_question,
        c.source_ref,
        c.source_excerpt,
        c.key_terms,
        c.paper_hits,
        c.weight,
      );
    }
    const questionIds = new Map<string, string>();
    for (const q of db
      .prepare("SELECT * FROM questions WHERE course_id = ? AND flagged = 0 AND origin = 'bite'")
      .all(source.id) as Record<string, unknown>[]) {
      const id = newId();
      questionIds.set(q.id as string, id);
      db.prepare(
        `INSERT INTO questions (id, course_id, concept_id, type, prompt, options, answer, rubric, explanation, origin, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'bite', ?)`,
      ).run(
        id,
        newCourseId,
        conceptIds.get(q.concept_id as string),
        q.type,
        q.prompt,
        q.options,
        q.answer,
        q.rubric,
        q.explanation,
        now,
      );
    }
    for (const b of db
      .prepare(
        "SELECT b.* FROM bites b JOIN concepts c ON c.id = b.concept_id WHERE c.course_id = ? AND b.flagged = 0",
      )
      .all(source.id) as Record<string, unknown>[]) {
      const checkId = questionIds.get(b.check_question_id as string);
      if (!checkId) continue;
      db.prepare(
        "INSERT INTO bites (id, concept_id, reel, text, key_terms, check_question_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      ).run(
        newId(),
        conceptIds.get(b.concept_id as string),
        b.reel,
        b.text,
        b.key_terms,
        checkId,
        now,
      );
    }
  })();
  return ownedCourse(deps, userId, newCourseId);
}
