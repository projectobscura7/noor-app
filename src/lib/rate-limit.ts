/**
 * Shared per-key rate limiter.
 *
 * Phase D1: prefers the distributed Redis backend (lib/kv.ts, Upstash REST) so
 * limits hold across serverless instances and cold starts. Falls back to the
 * in-memory sliding window when Redis is not configured or unreachable —
 * behaviour identical to Phase A on a single instance.
 */

import { incrWithWindow, kvEnabled } from '@/lib/kv';

interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

/** Evict stale buckets periodically to avoid unbounded memory growth. */
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup(windowMs: number) {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  for (const [key, bucket] of buckets) {
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
    if (bucket.timestamps.length === 0) buckets.delete(key);
  }
}

/**
 * Check whether `key` (usually "ip:route") is allowed.
 *
 * Phase D1: async, Redis-backed when configured (fixed window via INCR), with
 * automatic fallback to the in-memory sliding window. Returns true and records
 * the hit if under `limit` within `windowMs`, otherwise false.
 */
export async function checkRateLimit(
  key: string,
  { limit = 30, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {}
): Promise<boolean> {
  if (kvEnabled()) {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const count = await incrWithWindow(`rl:${key}`, windowSec);
    // Redis answered — it is authoritative (shared across all instances)
    if (count !== null) return count <= limit;
    // Redis unreachable → fall through to the local limiter (fail-open locally)
  }
  return checkRateLimitLocal(key, { limit, windowMs });
}

/** In-process sliding-window limiter (fallback + used by tests). */
export function checkRateLimitLocal(
  key: string,
  { limit = 30, windowMs = 60_000 }: { limit?: number; windowMs?: number } = {}
): boolean {
  cleanup(windowMs);
  const now = Date.now();
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);

  if (bucket.timestamps.length >= limit) {
    buckets.set(key, bucket);
    return false;
  }

  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return true;
}

/** Which backend is active — surfaced by /api/health for ops visibility. */
export function rateLimitBackend(): 'redis' | 'memory' {
  return kvEnabled() ? 'redis' : 'memory';
}

/**
 * Extract a client IP from proxy headers.
 * Handles BOTH Web Requests (`headers.get`) and Node-style requests
 * (`headers['x-forwarded-for']`) — next-auth v4 passes the latter to `authorize`.
 */
export function getClientIp(request: Request | { headers: Record<string, unknown> } | undefined): string {
  if (!request) return 'unknown';
  
  const headers = request?.headers;
  if (!headers) return 'unknown';

  try {
    // Web Request style (standard fetch Request)
    if (headers && typeof headers.get === 'function') {
      const h = headers as Headers;
      return (
        h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        h.get('x-real-ip') ||
        'unknown'
      );
    }

    // Node IncomingMessage style (plain object)
    const h = headers as Record<string, unknown>;
    const xff = h['x-forwarded-for'];
    const xffValue = Array.isArray(xff) ? xff[0] : xff;
    return (
      (typeof xffValue === 'string' ? xffValue.split(',')[0]?.trim() : undefined) ||
      (typeof h['x-real-ip'] === 'string' ? h['x-real-ip'] : undefined) ||
      'unknown'
    );
  } catch {
    return 'unknown';
  }
}
