/**
 * Today's session planner (FR-70, FR-71).
 *
 * Intent: decide what a student does with the next 2, 5 or 15 minutes, with no thinking required.
 * Order follows the learning science in docs/research.md: due reviews first (spacing), then weak
 * concepts (fix gaps), then new concepts ranked by exam weight (scope from past papers). Item
 * durations are estimates, not timers. The session always has at least one item when anything is
 * available, so a student never opens the app to an empty "nothing fits" screen.
 */
import { localDate } from "./credits.js";
import { isDue, WEAK } from "./scheduler.js";
import type { ConceptProgress } from "./types.js";

export const SESSION_LENGTHS = [2, 5, 15] as const;
export type SessionLength = (typeof SESSION_LENGTHS)[number];

export const ITEM_MINUTES = { review: 1, refresh: 1, bite: 3 } as const;

export interface PlannerConcept {
  conceptId: string;
  courseId: string;
  title: string;
  courseTitle: string;
  weight: number;
  paperHits: number;
  /** Position in the course map, for tie-breaking new concepts. */
  order: number;
  /** Whether the concept has at least one stored question usable for review. */
  hasQuestion: boolean;
  progress: ConceptProgress | null;
  examDate: string | null;
}

export type SessionItemType = "review" | "refresh" | "bite";

export interface SessionItem {
  type: SessionItemType;
  conceptId: string;
  courseId: string;
  title: string;
  courseTitle: string;
  minutes: number;
  reason: string;
}

export function planSession(
  concepts: PlannerConcept[],
  minutes: SessionLength,
  now: Date,
): SessionItem[] {
  const due = concepts
    .filter((c) => c.progress && c.hasQuestion && isDue(c.progress, now))
    .sort((a, b) => dueTime(a) - dueTime(b));

  const weak = concepts
    .filter(
      (c) =>
        c.progress?.studiedAt &&
        c.hasQuestion &&
        c.progress.mastery < WEAK &&
        !isDue(c.progress, now),
    )
    .sort((a, b) => a.progress!.mastery - b.progress!.mastery || b.weight - a.weight);

  const fresh = concepts
    .filter((c) => !c.progress?.studiedAt)
    .sort((a, b) => urgency(b, now) - urgency(a, now) || a.order - b.order);

  const candidates: SessionItem[] = [
    ...due.map((c) => item("review", c, "Due for review")),
    ...weak.map((c) => item("refresh", c, "Still shaky, worth one more go")),
    ...fresh.map((c) => item("bite", c, newReason(c))),
  ];

  const plan: SessionItem[] = [];
  let used = 0;
  for (const candidate of candidates) {
    if (used + candidate.minutes > minutes && plan.length > 0) continue;
    plan.push(candidate);
    used += candidate.minutes;
    if (used >= minutes) break;
  }
  return plan;
}

function item(type: SessionItemType, c: PlannerConcept, reason: string): SessionItem {
  return {
    type,
    conceptId: c.conceptId,
    courseId: c.courseId,
    title: c.title,
    courseTitle: c.courseTitle,
    minutes: ITEM_MINUTES[type],
    reason,
  };
}

const dueTime = (c: PlannerConcept) => new Date(c.progress!.dueAt!).getTime();

/** Exam weight, boosted when the exam is close so high-weight topics come first in the final weeks. */
function urgency(c: PlannerConcept, now: Date): number {
  if (!c.examDate) return c.weight;
  const days = (new Date(c.examDate).getTime() - now.getTime()) / 86_400_000;
  const boost = days <= 14 ? 1.5 : days <= 30 ? 1.2 : 1;
  return c.weight * boost;
}

function newReason(c: PlannerConcept): string {
  return c.paperHits > 0 ? `New, in ${c.paperHits} past paper${c.paperHits > 1 ? "s" : ""}` : "New";
}

/** Whole calendar days from today to `date` (YYYY-MM-DD), both in Malaysia time. */
export function daysUntil(date: string, now: Date): number {
  return Math.round((Date.parse(date) - Date.parse(localDate(now))) / 86_400_000);
}
