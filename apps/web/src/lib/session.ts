/**
 * The current study session, kept in sessionStorage so leaving and coming back resumes at the same
 * step (UX-04) without a server round trip.
 */
import type { SessionItem } from "@wau/core";

const KEY = "wau.session";

export interface StoredSession {
  items: SessionItem[];
  index: number;
  correct: number;
}

export function startSession(items: SessionItem[]): void {
  sessionStorage.setItem(
    KEY,
    JSON.stringify({ items, index: 0, correct: 0 } satisfies StoredSession),
  );
}

export function loadSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: StoredSession): void {
  sessionStorage.setItem(KEY, JSON.stringify(session));
}

export function endSession(): void {
  sessionStorage.removeItem(KEY);
}
