/**
 * Encryption for students' own AI keys (FR-83, FR-84, NFR-05).
 *
 * Intent: keys are encrypted with AES-256-GCM under the server secret before they touch the
 * database, decrypted only in memory at the moment of a generation call, and never sent back to
 * the browser. Only the provider, endpoint, model and the last four characters are kept in clear,
 * so the student can recognise what they saved. Any provider is accepted (not bound to one LLM).
 */
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { PROVIDERS, type Provider } from "../ai/models.js";
import type { Db } from "../db/database.js";

export interface SavedKey {
  provider: Provider;
  apiKey: string;
  baseUrl: string | null;
  model: string | null;
}

export interface KeyInfo {
  provider: Provider;
  baseUrl: string | null;
  model: string | null;
  last4: string;
}

export function saveApiKey(db: Db, secret: Buffer, userId: string, key: SavedKey, now: Date): void {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secret, iv);
  const ciphertext = Buffer.concat([cipher.update(key.apiKey, "utf8"), cipher.final()]);
  db.prepare(
    `INSERT INTO api_keys (user_id, provider, ciphertext, iv, tag, last4, base_url, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET provider = excluded.provider, ciphertext = excluded.ciphertext, iv = excluded.iv,
       tag = excluded.tag, last4 = excluded.last4, base_url = excluded.base_url, model = excluded.model, created_at = excluded.created_at`,
  ).run(
    userId,
    key.provider,
    ciphertext,
    iv,
    cipher.getAuthTag(),
    key.apiKey.slice(-4),
    key.baseUrl,
    key.model,
    now.toISOString(),
  );
}

export function loadApiKey(db: Db, secret: Buffer, userId: string): SavedKey | null {
  const row = db.prepare("SELECT * FROM api_keys WHERE user_id = ?").get(userId) as
    | {
        provider: Provider;
        ciphertext: Buffer;
        iv: Buffer;
        tag: Buffer;
        base_url: string | null;
        model: string | null;
      }
    | undefined;
  if (!row || !(PROVIDERS as readonly string[]).includes(row.provider)) return null;
  let apiKey: string;
  try {
    const decipher = createDecipheriv("aes-256-gcm", secret, row.iv);
    decipher.setAuthTag(row.tag);
    apiKey = Buffer.concat([decipher.update(row.ciphertext), decipher.final()]).toString("utf8");
  } catch {
    // The server secret changed. Losing the key must not lock the student out of everything else.
    console.error(`cannot decrypt the saved AI key of user ${userId}; was WAU_SECRET changed?`);
    return null;
  }
  return { provider: row.provider, apiKey, baseUrl: row.base_url, model: row.model };
}

export function keyInfo(db: Db, userId: string): KeyInfo | null {
  const row = db
    .prepare("SELECT provider, base_url, model, last4 FROM api_keys WHERE user_id = ?")
    .get(userId) as
    | { provider: Provider; base_url: string | null; model: string | null; last4: string }
    | undefined;
  return row && (PROVIDERS as readonly string[]).includes(row.provider)
    ? { provider: row.provider, baseUrl: row.base_url, model: row.model, last4: row.last4 }
    : null;
}

export function deleteApiKey(db: Db, userId: string): void {
  db.prepare("DELETE FROM api_keys WHERE user_id = ?").run(userId);
}
