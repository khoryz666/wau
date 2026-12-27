/**
 * Accounts: sign-up, sign-in, profile, plan changes and deletion (FR-01 to FR-03, FR-80, FR-85).
 *
 * Intent: emails are compared lower-cased and trimmed; error messages for sign-in never reveal
 * whether an email exists. Deleting an account cascades through every table.
 */
import { z } from "zod";
import type { Plan, User } from "@wau/core";
import type { Deps } from "../context.js";
import { toUser } from "../db/rows.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { badRequest, HttpError, notFound } from "../lib/errors.js";
import { newId } from "../lib/ids.js";

export const SignUpInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200),
  displayName: z.string().trim().min(1, "Tell us what to call you.").max(60),
});

export const SignInInput = z.object({
  email: z.string().trim().toLowerCase(),
  password: z.string(),
});

const emailTaken = () =>
  new HttpError(409, "That email already has an account. Sign in instead.", "email_taken");

export async function signUp(deps: Deps, input: z.infer<typeof SignUpInput>): Promise<User> {
  const exists = deps.db.prepare("SELECT 1 FROM users WHERE email = ?").get(input.email);
  if (exists) throw emailTaken();
  const passwordHash = await hashPassword(input.password);
  const id = newId();
  const { changes } = deps.db
    .prepare(
      "INSERT INTO users (id, email, password_hash, display_name, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING",
    )
    .run(id, input.email, passwordHash, input.displayName, deps.now().toISOString());
  if (changes === 0) throw emailTaken();
  return getUser(deps, id);
}

export async function signIn(deps: Deps, input: z.infer<typeof SignInInput>): Promise<User> {
  const row = deps.db.prepare("SELECT * FROM users WHERE email = ?").get(input.email) as
    Record<string, string> | undefined;
  const ok = row ? await verifyPassword(input.password, row.password_hash!) : false;
  if (!row || !ok)
    throw new HttpError(401, "That email and password do not match.", "bad_credentials");
  return toUser(row);
}

export function getUser(deps: Deps, id: string): User {
  const row = deps.db.prepare("SELECT * FROM users WHERE id = ?").get(id);
  if (!row) throw notFound("Account");
  return toUser(row as Record<string, unknown>);
}

export function deleteAccount(deps: Deps, userId: string): void {
  deps.db.prepare("DELETE FROM users WHERE id = ?").run(userId);
}

export const PlanInput = z.object({
  email: z.string().trim().toLowerCase(),
  plan: z.enum(["free", "semester", "monthly"]),
  expiresAt: z.string().datetime().nullable().optional(),
});

/** Records a plan change. Called by the admin endpoint until a payment gateway is integrated (FR-85). */
export function setPlan(deps: Deps, email: string, plan: Plan, expiresAt: string | null): User {
  if (plan !== "free" && !expiresAt) throw badRequest("Paid plans need an expiry date.");
  const result = deps.db
    .prepare("UPDATE users SET plan = ?, plan_expires_at = ? WHERE email = ?")
    .run(plan, plan === "free" ? null : expiresAt, email);
  if (result.changes === 0) throw notFound("Account");
  const row = deps.db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  return toUser(row as Record<string, unknown>);
}
