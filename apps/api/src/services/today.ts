/**
 * Today's session (FR-70 to FR-73).
 *
 * Intent: gather everything the planner needs across all of a student's courses, then let the
 * pure planner in @wau/core decide. This file only loads data; the decisions are tested in core.
 */
import {
  daysUntil,
  localDate,
  planSession,
  type PlannerConcept,
  type SessionLength,
} from "@wau/core";
import type { Deps } from "../context.js";
import { toProgress } from "../db/rows.js";
import { IN_LIVE_EXAM } from "./learning.js";

export function todayFor(deps: Deps, userId: string, minutes: SessionLength) {
  const now = deps.now();
  const rows = deps.db
    .prepare(
      `SELECT k.id, k.course_id, k.title, k.weight, k.paper_hits, k.position, c.title AS course_title, c.exam_date,
         EXISTS (SELECT 1 FROM questions q WHERE q.concept_id = k.id AND q.flagged = 0 AND q.type IN ('mcq','cloze') AND NOT ${IN_LIVE_EXAM}) AS has_question,
         p.concept_id AS p_concept, p.mastery, p.ease, p.interval_days, p.reps, p.lapses, p.due_at, p.studied_at
       FROM concepts k JOIN courses c ON c.id = k.course_id
       LEFT JOIN concept_progress p ON p.concept_id = k.id AND p.user_id = c.user_id
       WHERE c.user_id = ?`,
    )
    .all(userId) as Record<string, unknown>[];

  const concepts: PlannerConcept[] = rows.map((r) => ({
    conceptId: r.id as string,
    courseId: r.course_id as string,
    title: r.title as string,
    courseTitle: r.course_title as string,
    weight: r.weight as number,
    paperHits: r.paper_hits as number,
    order: r.position as number,
    hasQuestion: Boolean(r.has_question),
    progress: r.p_concept ? toProgress({ ...r, concept_id: r.p_concept }) : null,
    examDate: (r.exam_date as string | null) ?? null,
  }));

  const upcoming = deps.db
    .prepare(
      "SELECT title, exam_date FROM courses WHERE user_id = ? AND exam_date IS NOT NULL AND exam_date >= ? ORDER BY exam_date LIMIT 1",
    )
    .get(userId, localDate(now)) as { title: string; exam_date: string } | undefined;

  const courseCount = (
    deps.db.prepare("SELECT COUNT(*) AS n FROM courses WHERE user_id = ?").get(userId) as {
      n: number;
    }
  ).n;

  return {
    minutes,
    items: planSession(concepts, minutes, now),
    nextExam: upcoming
      ? {
          courseTitle: upcoming.title,
          date: upcoming.exam_date,
          daysLeft: daysUntil(upcoming.exam_date, now),
        }
      : null,
    courseCount,
    conceptCount: concepts.length,
  };
}
