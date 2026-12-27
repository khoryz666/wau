/**
 * Encryption for students' own API keys (FR-84, NFR-05).
 *
 * Intent: keys are encrypted with AES-256-GCM under the server secret before they touch the
 * database, decrypted only in memory at the moment of a generation call, and never sent back to
 * the browser. Only the last four characters are kept in clear so the student can recognise it.
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import type { Db } from "../db/database.js";

export function saveApiKey(
  db: Db,
  secret: Buffer,
  userId: string,
  apiKey: string,
  now: Date,
): void {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  db.prepare(
    `INSERT INTO api_keys (user_id, ciphertext, iv, tag, last4, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET ciphertext = excluded.ciphertext, iv = excluded.iv,
       tag = excluded.tag, last4 = excluded.last4, created_at = excluded.created_at`,
  ).run(userId, ciphertext, iv, cipher.getAuthTag(), apiKey.slice(-4), now.toISOString());
}

export function loadApiKey(db: Db, secret: Buffer, userId: string): string | null {
  const row = db
    .prepare("SELECT ciphertext, iv, tag FROM api_keys WHERE user_id = ?")
    .get(userId) as { ciphertext: Buffer; iv: Buffer; tag: Buffer } | undefined;
  if (!row) return null;
  const decipher = createDecipheriv("aes-256-gcm", secret, row.iv);
  decipher.setAuthTag(row.tag);
  return Buffer.concat([decipher.update(row.ciphertext), decipher.final()]).toString("utf8");
}

export function apiKeyLast4(db: Db, userId: string): string | null {
  const row = db.prepare("SELECT last4 FROM api_keys WHERE user_id = ?").get(userId) as
    { last4: string } | undefined;
  return row?.last4 ?? null;
}

export function deleteApiKey(db: Db, userId: string): void {
  db.prepare("DELETE FROM api_keys WHERE user_id = ?").run(userId);
}
