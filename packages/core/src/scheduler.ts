/**
 * Spaced review scheduling and mastery (FR-63, FR-64).
 *
 * Intent: a small SM-2 style scheduler that a student can reason about. A correct recall pushes
 * the next review further out; a miss brings it back in ten minutes and lowers the ease. Because
 * Wau exists for exams, intervals are capped so every studied concept comes back at least once
 * before the exam date. Mastery is a separate moving average so one lucky guess does not mark a
 * concept as mastered.
 */
import type { ConceptProgress } from "./types.js";

export const DAY_MS = 86_400_000;
const MIN_EASE = 1.3;
const MAX_EASE = 3.0;
const START_EASE = 2.5;
const RELEARN_MS = 10 * 60_000;

export function newProgress(conceptId: string): ConceptProgress {
  return {
    conceptId,
    mastery: 0,
    ease: START_EASE,
    intervalDays: 0,
    reps: 0,
    lapses: 0,
    dueAt: null,
    studiedAt: null,
  };
}

export interface ReviewOutcome {
  correct: boolean;
  /** 0..1, used for mastery; defaults to 1 or 0 from `correct`. */
  score?: number;
  now: Date;
  examDate?: string | null;
}

/** Apply one recall result to a concept's progress. Pure: returns a new object. */
export function review(progress: ConceptProgress, outcome: ReviewOutcome): ConceptProgress {
  const { correct, now } = outcome;
  const score = outcome.score ?? (correct ? 1 : 0);
  const next: ConceptProgress = { ...progress, studiedAt: progress.studiedAt ?? now.toISOString() };

  if (correct) {
    next.reps = progress.reps + 1;
    next.intervalDays =
      next.reps === 1 ? 1 : next.reps === 2 ? 3 : Math.round(progress.intervalDays * progress.ease);
    next.ease = Math.min(MAX_EASE, progress.ease + 0.05);
    next.intervalDays = capBeforeExam(next.intervalDays, now, outcome.examDate);
    next.dueAt = new Date(now.getTime() + next.intervalDays * DAY_MS).toISOString();
  } else {
    next.reps = 0;
    next.lapses = progress.lapses + 1;
    next.intervalDays = 0;
    next.ease = Math.max(MIN_EASE, progress.ease - 0.2);
    next.dueAt = new Date(now.getTime() + RELEARN_MS).toISOString();
  }
  next.mastery = updateMastery(progress.mastery, score, 0.35);
  return next;
}

/** Teach-back counts toward mastery but does not change the review schedule. */
export function applyTeachback(progress: ConceptProgress, scoreOutOf10: number): ConceptProgress {
  return { ...progress, mastery: updateMastery(progress.mastery, scoreOutOf10 / 10, 0.5) };
}

/** Exponential moving average toward the latest score. */
export function updateMastery(current: number, score: number, rate: number): number {
  const value = current + rate * (score - current);
  return Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000;
}

/** Keep at least one review before the exam: never schedule past half the remaining time. */
function capBeforeExam(intervalDays: number, now: Date, examDate?: string | null): number {
  if (!examDate) return intervalDays;
  const daysLeft = (new Date(examDate).getTime() - now.getTime()) / DAY_MS;
  if (daysLeft <= -1) return intervalDays; // The exam is over: back to normal spacing.
  if (daysLeft <= 1) return Math.max(1, Math.min(intervalDays, 1));
  return Math.max(1, Math.min(intervalDays, Math.floor(daysLeft / 2)));
}

export function isDue(progress: ConceptProgress, now: Date): boolean {
  return progress.dueAt !== null && new Date(progress.dueAt).getTime() <= now.getTime();
}

export const MASTERED = 0.8;
export const WEAK = 0.5;
