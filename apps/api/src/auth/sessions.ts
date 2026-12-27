/**
 * Session tokens (FR-02).
 *
 * Intent: the browser holds a random token in an HTTP-only cookie; the database only stores its
 * SHA-256 hash, so a database leak does not leak live sessions. Sessions last 30 days.
 */
import { createHash, randomBytes } from "node:crypto";
import type { Db } from "../db/database.js";

export const SESSION_COOKIE = "wau_session";
export const SESSION_DAYS = 30;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function createSession(db: Db, userId: string, now: Date): string {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000).toISOString();
  db.prepare("DELETE FROM sessions WHERE user_id = ? AND expires_at < ?").run(
    userId,
    now.toISOString(),
  );
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
    hashToken(token),
    userId,
    expires,
  );
  return token;
}

export function userIdForSession(db: Db, token: string, now: Date): string | null {
  const row = db
    .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
    .get(hashToken(token)) as { user_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < now.getTime()) {
    deleteSession(db, token);
    return null;
  }
  return row.user_id;
}

export function deleteSession(db: Db, token: string): void {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(token));
}
