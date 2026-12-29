/**
 * Course map build job (FR-20 to FR-24).
 *
 * Intent: building a map can take a minute with a real model, so it runs as a background job that
 * the browser polls. The job record carries progress and a plain-language message (UX-06). The
 * pipeline is: generate the draft, normalize it, weigh concepts against past papers with the
 * deterministic counter in @wau/core, attach each concept's source excerpt, then replace the old
 * map in one transaction so a failed build never leaves half a map behind. On a rebuild, concepts
 * with the same title keep their row, and with it their progress, bites and answers (FR-25). The
 * build is charged once the AI has returned a map, so a failed AI call is free.
 */
import { findExcerpt, normalizeCourseMap, weighConcepts, type Job, type User } from "@wau/core";
import type { Deps } from "../context.js";
import { toJob } from "../db/rows.js";
import { badRequest, HttpError, notFound } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { MAX_NOTES_CHARS, ownedCourse, sourceTexts } from "./courses.js";
import { assertCanBuild, chargeBuild } from "./usage.js";

/** Promises of running jobs, so tests can await completion. */
const running = new Map<string, Promise<void>>();

export function startBuild(deps: Deps, user: User, courseId: string): Job {
  const course = ownedCourse(deps, user.id, courseId);
  const notes = sourceTexts(deps, course.id, "notes");
  if (notes.length === 0) {
    throw badRequest("Add at least one lecture notes file first.");
  }
  const active = deps.db
    .prepare("SELECT * FROM jobs WHERE course_id = ? AND status IN ('queued','running')")
    .get(course.id);
  if (active) return toJob(active as Record<string, unknown>);

  const ai = deps.aiFor(user.id);
  assertCanBuild(deps, user, ai.mode);
  const size = notes.reduce((sum, n) => sum + n.text.length, 0);
  if (ai.mode === "hosted" && size > MAX_NOTES_CHARS)
    throw badRequest(
      "These notes are too long for one course. Remove a file, or split them into two courses.",
    );

  const id = newId();
  deps.db
    .prepare(
      "INSERT INTO jobs (id, user_id, course_id, type, status, message, created_at) VALUES (?, ?, ?, 'build_course', 'queued', ?, ?)",
    )
    .run(id, user.id, course.id, "Waiting to start", deps.now().toISOString());

  const work = runBuild(deps, id, user.id, course.id).finally(() => running.delete(id));
  running.set(id, work);
  return getJob(deps, user.id, id);
}

async function runBuild(
  deps: Deps,
  jobId: string,
  userId: string,
  courseId: string,
): Promise<void> {
  const update = (
    status: Job["status"],
    progress: number,
    message: string,
    error: string | null = null,
  ) =>
    deps.db
      .prepare(
        "UPDATE jobs SET status = ?, progress = ?, message = ?, error = ?, finished_at = ? WHERE id = ?",
      )
      .run(
        status,
        progress,
        message,
        error,
        status === "done" || status === "failed" ? deps.now().toISOString() : null,
        jobId,
      );

  try {
    update("running", 0.1, "Reading your notes and past papers");
    const course = ownedCourse(deps, userId, courseId);
    const notes = sourceTexts(deps, courseId, "notes");
    const papers = sourceTexts(deps, courseId, "past_paper");
    const ai = deps.aiFor(userId);

    update("running", 0.3, "Finding the big problem and the structure");
    const draft = normalizeCourseMap(
      await ai.generator.buildCourseMap({
        title: course.title,
        kind: course.kind,
        notes,
        pastPapers: papers,
      }),
    );
    if (draft.modules.length === 0) {
      throw new HttpError(
        422,
        "Wau could not find a structure in these notes. Try notes with headings.",
        "empty_map",
      );
    }
    chargeBuild(deps, userId, ai.mode);

    update("running", 0.8, "Checking which topics your past papers ask about");
    const allNotes = notes.map((n) => n.text).join("\n\n");
    const flat = draft.modules.flatMap((m) => m.concepts);
    const weights = weighConcepts(
      flat,
      papers.map((p) => p.text),
    );

    const db = deps.db;
    db.transaction(() => {
      const oldModules = db.prepare("SELECT id FROM modules WHERE course_id = ?").all(courseId) as {
        id: string;
      }[];
      const oldConcepts = new Map(
        (
          db.prepare("SELECT title, id FROM concepts WHERE course_id = ?").all(courseId) as {
            title: string;
            id: string;
          }[]
        ).map((c) => [c.title, c.id]),
      );
      db.prepare("UPDATE courses SET big_problem = ? WHERE id = ?").run(draft.bigProblem, courseId);
      let conceptIndex = 0;
      draft.modules.forEach((m, mi) => {
        const moduleId = newId();
        db.prepare(
          "INSERT INTO modules (id, course_id, position, title, summary) VALUES (?, ?, ?, ?, ?)",
        ).run(moduleId, courseId, mi, m.title, m.summary);
        for (const c of m.concepts) {
          const w = weights[conceptIndex]!;
          db.prepare(
            `INSERT INTO concepts (id, course_id, module_id, position, title, why_it_matters, hook_question, source_ref, source_excerpt, key_terms, paper_hits, weight)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET module_id = excluded.module_id, position = excluded.position,
               why_it_matters = excluded.why_it_matters, hook_question = excluded.hook_question,
               source_ref = excluded.source_ref, source_excerpt = excluded.source_excerpt,
               key_terms = excluded.key_terms, paper_hits = excluded.paper_hits, weight = excluded.weight`,
          ).run(
            oldConcepts.get(c.title) ?? newId(),
            courseId,
            moduleId,
            conceptIndex,
            c.title,
            c.whyItMatters,
            c.hookQuestion,
            c.sourceRef,
            findExcerpt(allNotes, `${c.sourceRef} ${c.title} ${c.keyTerms.join(" ")}`),
            JSON.stringify(c.keyTerms),
            w.paperHits,
            w.weight,
          );
          oldConcepts.delete(c.title); // A repeated title gets its own row.
          conceptIndex++;
        }
      });
      // Deleting the old modules also deletes the concepts that were not carried over.
      for (const m of oldModules) db.prepare("DELETE FROM modules WHERE id = ?").run(m.id);
      db.prepare(
        "DELETE FROM exams WHERE course_id = ? AND id NOT IN (SELECT exam_id FROM exam_items)",
      ).run(courseId);
      // A running exam can lose questions whose concept is gone; score it out of what is left.
      db.prepare(
        "UPDATE exams SET max_score = (SELECT COUNT(*) FROM exam_items WHERE exam_id = exams.id) WHERE course_id = ? AND status = 'in_progress'",
      ).run(courseId);
    })();

    update("done", 1, `Your map has ${draft.modules.length} modules and ${flat.length} concepts`);
  } catch (error) {
    const message =
      error instanceof HttpError ? error.message : "The build failed. Please try again.";
    console.error("build failed", error instanceof HttpError ? error.code : error);
    update("failed", 1, message, message);
  }
}

export function getJob(deps: Deps, userId: string, jobId: string): Job {
  const row = deps.db.prepare("SELECT * FROM jobs WHERE id = ? AND user_id = ?").get(jobId, userId);
  if (!row) throw notFound("Job");
  return toJob(row as Record<string, unknown>);
}

/** Test helper: wait for a job started by this process. */
export async function waitForJob(jobId: string): Promise<void> {
  await running.get(jobId);
}

/** On startup, jobs left running by a crash are marked failed so the student can retry (UX-04). */
export function failStaleJobs(deps: Deps): void {
  deps.db
    .prepare(
      "UPDATE jobs SET status = 'failed', error = ?, message = ? WHERE status IN ('queued','running')",
    )
    .run("The server restarted. Please build again.", "The server restarted. Please build again.");
}
