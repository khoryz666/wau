/**
 * Fixed-window rate limiter for sign-in and sign-up (NFR-10).
 *
 * Intent: slow down password guessing without extra infrastructure. In-memory is enough for a
 * single server; behind several servers, move this to a shared store.
 */
/** Expired entries are swept once this many addresses are remembered. */
const MAX_KEYS = 10_000;

export class RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns true when the call is allowed. */
  allow(key: string, nowMs: number): boolean {
    const entry = this.hits.get(key);
    if (!entry || entry.resetAt <= nowMs) {
      if (this.hits.size >= MAX_KEYS)
        for (const [k, e] of this.hits) if (e.resetAt <= nowMs) this.hits.delete(k);
      this.hits.set(key, { count: 1, resetAt: nowMs + this.windowMs });
      return true;
    }
    entry.count++;
    return entry.count <= this.limit;
  }
}
