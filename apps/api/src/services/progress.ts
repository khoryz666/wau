/**
 * Concept progress: reads and writes the spaced review state (FR-63, FR-64).
 *
 * Intent: a thin persistence layer over the pure scheduler in @wau/core. Also records a strength
 * in memory the first time a concept crosses the mastered threshold, so later content can build
 * on it instead of repeating it.
 */
import { applyTeachback, MASTERED, newProgress, review, type ConceptProgress } from "@wau/core";
import type { Deps } from "../context.js";
import { toProgress } from "../db/rows.js";
import { addMemory } from "./memory.js";

export function getProgress(deps: Deps, userId: string, conceptId: string): ConceptProgress {
  const row = deps.db
    .prepare("SELECT * FROM concept_progress WHERE user_id = ? AND concept_id = ?")
    .get(userId, conceptId);
  return row ? toProgress(row as Record<string, unknown>) : newProgress(conceptId);
}

function save(deps: Deps, userId: string, p: ConceptProgress): void {
  deps.db
    .prepare(
      `INSERT INTO concept_progress (user_id, concept_id, mastery, ease, interval_days, reps, lapses, due_at, studied_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, concept_id) DO UPDATE SET mastery = excluded.mastery, ease = excluded.ease,
         interval_days = excluded.interval_days, reps = excluded.reps, lapses = excluded.lapses,
         due_at = excluded.due_at, studied_at = excluded.studied_at`,
    )
    .run(
      userId,
      p.conceptId,
      p.mastery,
      p.ease,
      p.intervalDays,
      p.reps,
      p.lapses,
      p.dueAt,
      p.studiedAt,
    );
}

interface Target {
  userId: string;
  courseId: string;
  conceptId: string;
  conceptTitle: string;
  examDate: string | null;
}

export function recordRecall(
  deps: Deps,
  t: Target,
  correct: boolean,
  score: number,
): ConceptProgress {
  const before = getProgress(deps, t.userId, t.conceptId);
  const after = review(before, { correct, score, now: deps.now(), examDate: t.examDate });
  save(deps, t.userId, after);
  noteStrength(deps, t, before, after);
  return after;
}

export function recordTeachback(deps: Deps, t: Target, scoreOutOf10: number): ConceptProgress {
  const before = getProgress(deps, t.userId, t.conceptId);
  const after = applyTeachback(before, scoreOutOf10);
  save(deps, t.userId, after);
  noteStrength(deps, t, before, after);
  return after;
}

function noteStrength(deps: Deps, t: Target, before: ConceptProgress, after: ConceptProgress) {
  if (before.mastery < MASTERED && after.mastery >= MASTERED) {
    addMemory(deps, t.userId, t.courseId, t.conceptId, "strength", `Solid on ${t.conceptTitle}.`);
  }
}
