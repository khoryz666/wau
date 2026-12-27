/**
 * Credit pricing, weekly allowances and course build caps (FR-81, FR-82, NFR-11).
 *
 * Intent: make limits predictable and keep every plan at or above break-even for its heaviest
 * possible user (docs/business-model.md). Every job has a fixed price shown before it runs, the
 * weekly allowance resets every Monday 00:00 Malaysia time, and course builds (the expensive job)
 * have their own rolling cap. Only hosted AI is charged: BYOK and offline draft mode are always
 * free (acceptance criterion 6). Reviews are never priced because they reuse stored questions.
 * If you change a number here, redo the worst-case table in the business model first.
 */
import type { AiMode, ExamKind, Plan } from "./types.js";

export const CREDIT_COST = {
  bite: 1,
  quiz: 3,
  midterm: 8,
  final: 12,
  teachback: 1,
  fix: 1,
} as const;
export type Chargeable = keyof typeof CREDIT_COST;

export const WEEKLY_ALLOWANCE: Record<Plan, number> = { free: 40, semester: 300, monthly: 300 };

/** Course builds allowed per rolling window. Reusing a shared map never counts. */
export const BUILD_LIMIT: Record<Plan, { count: number; windowDays: number }> = {
  free: { count: 1, windowDays: 120 },
  semester: { count: 8, windowDays: 120 },
  monthly: { count: 2, windowDays: 30 },
};

export const EXAM_FORMAT: Record<ExamKind, { questions: number; minutes: number }> = {
  quiz: { questions: 5, minutes: 5 },
  midterm: { questions: 15, minutes: 30 },
  final: { questions: 25, minutes: 60 },
};

export function costOf(job: Chargeable, mode: AiMode): number {
  return mode === "hosted" ? CREDIT_COST[job] : 0;
}

export function buildWindowStart(plan: Plan, now: Date): Date {
  return new Date(now.getTime() - BUILD_LIMIT[plan].windowDays * 86_400_000);
}

/** Malaysia is UTC+8 with no daylight saving. */
const MYT_OFFSET_MS = 8 * 3_600_000;

/** Today's date in Malaysia as YYYY-MM-DD. */
export function localDate(now: Date): string {
  return new Date(now.getTime() + MYT_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the current credit week (Monday 00:00 MYT) as a UTC Date. */
export function weekStart(now: Date): Date {
  const local = new Date(now.getTime() + MYT_OFFSET_MS);
  const day = (local.getUTCDay() + 6) % 7; // Monday = 0
  const startLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() - day,
  );
  return new Date(startLocal - MYT_OFFSET_MS);
}

export function nextReset(now: Date): Date {
  return new Date(weekStart(now).getTime() + 7 * 86_400_000);
}

/** A paid plan past its expiry date behaves as Free. Content is never affected (FR-91). */
export function effectivePlan(plan: Plan, expiresAt: string | null, now: Date): Plan {
  if (plan === "free") return plan;
  if (expiresAt && new Date(expiresAt).getTime() < now.getTime()) return "free";
  return plan;
}
