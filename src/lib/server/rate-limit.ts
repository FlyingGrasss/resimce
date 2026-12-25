import { isIP } from "node:net";

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/** Async so a shared store (e.g. Redis) can replace the in-process one. */
export interface RateLimiter {
  check(key: string): Promise<RateLimitDecision>;
}

export interface MemoryRateLimiterOptions {
  limit: number;
  windowMs: number;
  maxKeys?: number;
  now?: () => number;
}

/**
 * Best-effort fixed-window limiter. State lives in one process: every
 * serverless instance counts separately and forgets its counts on restart.
 */
export function createMemoryRateLimiter({
  limit,
  windowMs,
  maxKeys = 5_000,
  now = Date.now,
}: MemoryRateLimiterOptions): RateLimiter {
  const windows = new Map<string, { count: number; resetAt: number }>();

  return {
    async check(key) {
      const at = now();
      const current = windows.get(key);
      if (current && current.resetAt > at) {
        if (current.count >= limit) {
          return {
            allowed: false,
            retryAfterSeconds: Math.max(
              1,
              Math.ceil((current.resetAt - at) / 1000),
            ),
          };
        }
        current.count += 1;
        return { allowed: true };
      }

      // Re-insert so Map order stays oldest-first, then keep memory bounded.
      windows.delete(key);
      while (windows.size >= maxKeys) {
        const oldest = windows.keys().next();
        if (oldest.done) break;
        windows.delete(oldest.value);
      }
      windows.set(key, { count: 1, resetAt: at + windowMs });
      return { allowed: true };
    },
  };
}

/**
 * Client IP from the one header the hosting proxy is known to overwrite. The
 * value must be a single address: in a list, the first items may come from the
 * caller. Returns null when no header is trusted or the value is not an IP, so
 * unknown callers never share one client bucket.
 */
export function clientAddress(
  headers: Headers,
  trustedHeader: string | undefined,
): string | null {
  if (!trustedHeader) return null;
  const value = headers.get(trustedHeader)?.trim();
  return value && isIP(value) ? value : null;
}
