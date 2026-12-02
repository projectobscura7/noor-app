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
  /** Largest window seen for this key; cleanup must not shorten a strict bucket. */
  windowMs: number;
}

const buckets = new Map<string, Bucket>();

/** Evict stale buckets periodically to avoid unbounded memory growth. */
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  lastCleanup = now;
  // Prune each bucket with its own window. Using the current request's window
  // here let a 60s route purge 3/h and 24h buckets, bypassing their limits.
  for (const [key, bucket] of buckets) {
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < bucket.windowMs);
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
  cleanup();
  const now = Date.now();
  const bucket = buckets.get(key) ?? { timestamps: [], windowMs };
  bucket.windowMs = Math.max(bucket.windowMs, windowMs);
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < bucket.windowMs);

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
 * Number of reverse proxies in front of the app that append to
 * `X-Forwarded-For`. Defaults to 0 (direct exposure): forwarded headers are
 * ignored, because any client can forge them. Set to 1 for the documented
 * Caddy/Vercel single-proxy setup, 2 for proxy chains, etc.
 */
function trustedProxyCount(): number {
  const raw = process.env.TRUSTED_PROXY_COUNT;
  if (raw === undefined || raw.trim() === '') {
    // Vercel's edge sanitizes and sets X-Forwarded-For; one trusted hop.
    return process.env.VERCEL ? 1 : 0;
  }
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10) return 0;
  return parsed;
}

/**
 * Pick the client IP from a forwarded list. Only the entries appended by
 * trusted proxies are usable; the right-most untrusted hop is the client.
 * Spoofed values sent by the client sit to the left and are ignored.
 */
function forwardedClientIp(forwarded: string | undefined, realIp?: string): string | undefined {
  const trusted = trustedProxyCount();
  if (trusted === 0) return undefined;

  const parts = (forwarded ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length > 0) {
    // For N trusted proxies, the client is N entries from the right. If the
    // header is shorter than expected, the left-most entry is the best bet.
    return parts.length >= trusted ? parts[parts.length - trusted] : parts[0];
  }
  return realIp?.trim() || undefined;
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
      // Platforms that expose the socket peer directly are authoritative.
      const direct = (request as { ip?: unknown }).ip;
      if (typeof direct === 'string' && direct.trim()) return direct.trim();
      return (
        forwardedClientIp(
          h.get('x-forwarded-for') ?? undefined,
          h.get('x-real-ip') ?? undefined
        ) || 'unknown'
      );
    }

    // Node IncomingMessage style (plain object)
    const h = headers as Record<string, unknown>;
    const xff = h['x-forwarded-for'];
    const xffValue = Array.isArray(xff) ? xff.join(',') : xff;
    const realValue = Array.isArray(h['x-real-ip']) ? h['x-real-ip'][0] : h['x-real-ip'];
    return (
      forwardedClientIp(
        typeof xffValue === 'string' ? xffValue : undefined,
        typeof realValue === 'string' ? realValue : undefined
      ) || 'unknown'
    );
  } catch {
    return 'unknown';
  }
}
