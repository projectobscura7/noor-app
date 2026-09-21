/**
 * Shared per-IP rate limiter (sliding window, in-memory).
 *
 * NOTE: per-process only. On multi-instance/serverless deployments each
 * instance counts separately — Phase D replaces this with a Redis-backed
 * counter (same interface, see docs/BACKEND-AUDIT.md §10 Phase D).
 */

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
 * Returns true and records the hit if under `limit` within `windowMs`,
 * otherwise returns false without recording.
 */
export function checkRateLimit(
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

/**
 * Extract a client IP from proxy headers.
 * Handles BOTH Web Requests (`headers.get`) and Node-style requests
 * (`headers['x-forwarded-for']`) — next-auth v4 passes the latter to `authorize`.
 */
export function getClientIp(request: Request | { headers: Record<string, unknown> }): string {
  const headers = request?.headers as unknown;
  if (!headers) return 'unknown';

  // Web Request style
  if (typeof (headers as Headers).get === 'function') {
    const h = headers as Headers;
    return (
      h.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      h.get('x-real-ip') ||
      'unknown'
    );
  }

  // Node IncomingMessage style
  const h = headers as Record<string, unknown>;
  const xff = h['x-forwarded-for'];
  const xffValue = Array.isArray(xff) ? xff[0] : xff;
  return (
    (typeof xffValue === 'string' ? xffValue.split(',')[0]?.trim() : undefined) ||
    (typeof h['x-real-ip'] === 'string' ? h['x-real-ip'] : undefined) ||
    'unknown'
  );
}
