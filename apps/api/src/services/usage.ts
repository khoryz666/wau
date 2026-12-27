/**
 * Credits and course build caps (FR-81, FR-82, NFR-11).
 *
 * Intent: check before spending, record after success. A failed AI call never costs the student
 * anything. BYOK and offline mode are free. The caps here are what keeps every plan at or above
 * break-even, so they are enforced on the server, never only in the UI.
 */
import {
  BUILD_LIMIT,
  CREDIT_COST,
  WEEKLY_ALLOWANCE,
  buildWindowStart,
  costOf,
  effectivePlan,
  nextReset,
  weekStart,
  type AiMode,
  type Chargeable,
  type Plan,
  type User,
} from "@wau/core";
import type { Deps } from "../context.js";
import { newId } from "../lib/ids.js";
import { outOfCredits } from "../lib/errors.js";

export interface Usage {
  plan: Plan;
  credits: { allowance: number; spent: number; remaining: number; resetsAt: string };
  builds: { limit: number; used: number; remaining: number; windowDays: number };
}

export function usageFor(deps: Deps, user: User): Usage {
  const now = deps.now();
  const plan = effectivePlan(user.plan, user.planExpiresAt, now);
  const spent = sumSince(deps, user.id, "credits", weekStart(now));
  const used = sumSince(deps, user.id, "build", buildWindowStart(plan, now));
  const allowance = WEEKLY_ALLOWANCE[plan];
  const limit = BUILD_LIMIT[plan].count;
  return {
    plan,
    credits: {
      allowance,
      spent,
      remaining: Math.max(0, allowance - spent),
      resetsAt: nextReset(now).toISOString(),
    },
    builds: {
      limit,
      used,
      remaining: Math.max(0, limit - used),
      windowDays: BUILD_LIMIT[plan].windowDays,
    },
  };
}

export function assertCanSpend(deps: Deps, user: User, job: Chargeable, mode: AiMode): void {
  const cost = costOf(job, mode);
  if (cost === 0) return;
  const { credits } = usageFor(deps, user);
  if (credits.remaining < cost) {
    throw outOfCredits(
      `This needs ${cost} credits and you have ${credits.remaining}. Credits reset on Monday. Your saved bites and reviews still work.`,
    );
  }
}

export function charge(deps: Deps, user: User, job: Chargeable, mode: AiMode): void {
  const cost = costOf(job, mode);
  if (cost === 0) return;
  record(deps, user.id, "credits", cost, job);
}

export function assertCanBuild(deps: Deps, user: User, mode: AiMode): void {
  if (mode !== "hosted") return;
  const { builds } = usageFor(deps, user);
  if (builds.remaining === 0) {
    throw outOfCredits(
      `You have used all ${builds.limit} course builds for this period. Join a classmate's shared map, or add your own AI key.`,
    );
  }
}

export function chargeBuild(deps: Deps, userId: string, mode: AiMode): void {
  if (mode === "hosted") record(deps, userId, "build", 1, "build_course");
}

function record(
  deps: Deps,
  userId: string,
  kind: "credits" | "build",
  amount: number,
  reason: string,
) {
  deps.db
    .prepare(
      "INSERT INTO usage_ledger (id, user_id, kind, amount, reason, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(newId(), userId, kind, amount, reason, deps.now().toISOString());
}

function sumSince(deps: Deps, userId: string, kind: "credits" | "build", since: Date): number {
  const row = deps.db
    .prepare(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM usage_ledger WHERE user_id = ? AND kind = ? AND created_at >= ?",
    )
    .get(userId, kind, since.toISOString()) as { total: number };
  return row.total;
}

export { CREDIT_COST };
