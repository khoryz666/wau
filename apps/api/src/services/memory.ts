/**
 * Learner memory (FR-60 to FR-62, FR-65).
 *
 * Intent: Wau remembers what each student gets wrong and right, per course, and passes it to every
 * generation call. A misconception is resolved after two later correct answers on the same
 * concept, so memory reflects the student now, not their worst day. Students can see and delete
 * every entry.
 */
import type { LearnerMemory, MemoryEntry, MemoryKind } from "@wau/core";
import type { Deps } from "../context.js";
import { toMemory } from "../db/rows.js";
import { newId } from "../lib/ids.js";
import { notFound } from "../lib/errors.js";

const MAX_IN_PROMPT = { misconception: 8, strength: 5, preference: 5 } as const;
const CORRECT_TO_RESOLVE = 2;

export function memoryForPrompt(deps: Deps, userId: string, courseId: string): LearnerMemory {
  const rows = deps.db
    .prepare(
      `SELECT kind, text FROM memory_entries
       WHERE user_id = ? AND course_id = ? AND resolved_at IS NULL
       ORDER BY created_at DESC`,
    )
    .all(userId, courseId) as { kind: MemoryKind; text: string }[];
  const pick = (kind: MemoryKind) =>
    rows
      .filter((r) => r.kind === kind)
      .slice(0, MAX_IN_PROMPT[kind])
      .map((r) => r.text);
  return {
    misconceptions: pick("misconception"),
    strengths: pick("strength"),
    preferences: pick("preference"),
  };
}

export function addMemory(
  deps: Deps,
  userId: string,
  courseId: string,
  conceptId: string | null,
  kind: MemoryKind,
  text: string,
): void {
  // Skip exact duplicates that are still open, so repeated mistakes do not flood the prompt.
  const duplicate = deps.db
    .prepare(
      "SELECT 1 FROM memory_entries WHERE user_id = ? AND course_id = ? AND kind = ? AND text = ? AND resolved_at IS NULL",
    )
    .get(userId, courseId, kind, text);
  if (duplicate) return;
  deps.db
    .prepare(
      "INSERT INTO memory_entries (id, user_id, course_id, concept_id, kind, text, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(newId(), userId, courseId, conceptId, kind, text, deps.now().toISOString());
}

/** After a correct answer: resolve misconceptions on this concept that now have two later correct answers. */
export function resolveMisconceptions(deps: Deps, userId: string, conceptId: string): void {
  const open = deps.db
    .prepare(
      "SELECT id, created_at FROM memory_entries WHERE user_id = ? AND concept_id = ? AND kind = 'misconception' AND resolved_at IS NULL",
    )
    .all(userId, conceptId) as { id: string; created_at: string }[];
  for (const entry of open) {
    const { n } = deps.db
      .prepare(
        `SELECT COUNT(*) AS n FROM attempts a JOIN questions q ON q.id = a.question_id
         WHERE a.user_id = ? AND q.concept_id = ? AND a.correct = 1 AND a.created_at > ?`,
      )
      .get(userId, conceptId, entry.created_at) as { n: number };
    if (n >= CORRECT_TO_RESOLVE) {
      deps.db
        .prepare("UPDATE memory_entries SET resolved_at = ? WHERE id = ?")
        .run(deps.now().toISOString(), entry.id);
    }
  }
}

export interface MemoryView extends MemoryEntry {
  courseTitle: string;
  conceptTitle: string | null;
}

export function listMemory(deps: Deps, userId: string): MemoryView[] {
  const rows = deps.db
    .prepare(
      `SELECT m.*, c.title AS course_title, k.title AS concept_title FROM memory_entries m
       JOIN courses c ON c.id = m.course_id LEFT JOIN concepts k ON k.id = m.concept_id
       WHERE m.user_id = ? ORDER BY m.resolved_at IS NOT NULL, m.created_at DESC`,
    )
    .all(userId) as Record<string, string>[];
  return rows.map((r) => ({
    ...toMemory(r),
    courseTitle: r.course_title!,
    conceptTitle: r.concept_title ?? null,
  }));
}

export function deleteMemory(deps: Deps, userId: string, id: string): void {
  const result = deps.db
    .prepare("DELETE FROM memory_entries WHERE id = ? AND user_id = ?")
    .run(id, userId);
  if (result.changes === 0) throw notFound("Memory entry");
}
