/**
 * Per-user sliding-window rate limiter for Cloudflare Workers.
 *
 * Uses an in-memory Map (isolate-scoped). Each key tracks timestamps within
 * the sliding window; expired entries are pruned on every check. This is
 * appropriate for single-isolate demo/coursework deployments. For multi-isolate
 * production, replace with Workers KV or Durable Objects.
 */

export interface RateLimitConfig {
  /** Maximum requests allowed within the window. */
  max: number
  /** Window duration in milliseconds. */
  windowMs: number
}

const buckets = new Map<string, number[]>()

/** Remove expired timestamps and check if the limit is exceeded. */
export function checkRateLimit(key: string, config: RateLimitConfig, now = Date.now()): {
  allowed: boolean
  remaining: number
  retryAfterMs: number
} {
  const cutoff = now - config.windowMs
  let timestamps = buckets.get(key)

  if (timestamps) {
    // Prune timestamps outside the window.
    timestamps = timestamps.filter((t) => t > cutoff)
  } else {
    timestamps = []
  }

  if (timestamps.length >= config.max) {
    const oldestInWindow = timestamps[0]
    const retryAfterMs = oldestInWindow + config.windowMs - now
    buckets.set(key, timestamps)
    return { allowed: false, remaining: 0, retryAfterMs: Math.max(retryAfterMs, 1) }
  }

  timestamps.push(now)
  buckets.set(key, timestamps)
  return { allowed: true, remaining: config.max - timestamps.length, retryAfterMs: 0 }
}

/** Prune stale buckets older than 2× the longest window. Used for GC. */
export function pruneStale(maxAgeMs = 120_000): void {
  const cutoff = Date.now() - maxAgeMs
  for (const [key, timestamps] of buckets) {
    const newest = timestamps[timestamps.length - 1]
    if (newest < cutoff) buckets.delete(key)
  }
}

/** Clear all buckets (used in tests). */
export function resetRateLimits(): void {
  buckets.clear()
}
