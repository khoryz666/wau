/**
 * Identifier and time helpers.
 *
 * Intent: ids are random UUIDs (unguessable, so a leaked id alone grants nothing; ownership is
 * still checked on every request). Share codes are short and easy to read aloud in class.
 */
import { randomBytes, randomUUID } from "node:crypto";

export const newId = (): string => randomUUID();

/** 6 characters from an alphabet without look-alikes (no 0/O, 1/I/L). */
export function newShareCode(): string {
  const alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const bytes = randomBytes(6);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
