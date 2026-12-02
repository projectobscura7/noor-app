/**
 * D1 — Shared L2 cache + distributed counters (docs/BACKEND-AUDIT.md §10 Phase D).
 *
 * Backend: Upstash Redis **REST** API. Zero dependencies — plain `fetch`, so it
 * runs in both Node and Edge runtimes and adds nothing to the bundle when
 * unconfigured.
 *
 * Env (both required to enable):
 *   UPSTASH_REDIS_REST_URL=https://<db>.upstash.io
 *   UPSTASH_REDIS_REST_TOKEN=<token>
 *
 * When unset, every helper degrades gracefully: `kvEnabled()` returns false and
 * callers fall back to the in-process implementations (L1 map, local rate
 * limiter). Development and single-instance self-hosting therefore behave
 * exactly as before Phase D — no Redis required.
 *
 * Failure policy: all network calls are best-effort. A Redis outage returns
 * `null` (never throws) so the request path continues against origin.
 */

const REST_URL = (process.env.UPSTASH_REDIS_REST_URL || '').trim().replace(/\/+$/, '');
const REST_TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
const REQUEST_TIMEOUT_MS = 1500;

type CommandArg = string | number;

/** True when a Redis backend is configured (env vars present). */
export function kvEnabled(): boolean {
  return Boolean(REST_URL && REST_TOKEN);
}

/** Run a Redis pipeline. Returns per-command results, or null on any failure. */
async function pipeline(commands: CommandArg[][]): Promise<unknown[] | null> {
  if (!kvEnabled() || commands.length === 0) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${REST_URL}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${REST_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: unknown; error?: string }[];
    if (!Array.isArray(json)) return null;
    return json.map((entry) => (entry && 'result' in entry ? entry.result : null));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ─── L1 (per-process) cache in front of L2 ──────────────────────────────────

type L1Entry = { value: unknown; expires: number; size: number };

const L1 = new Map<string, L1Entry>();
const L1_MAX = 500;
/** Hard ceiling for the per-process cache. Quran payloads can be multi-MB. */
const L1_MAX_BYTES = 64 * 1024 * 1024;
/** Values above this stay in L2/CDN only — parsing them in every process is costly. */
const L1_MAX_VALUE_BYTES = 256 * 1024;

let l1Bytes = 0;

function byteLength(value: string): number {
  // Node buffers measure UTF-8 accurately; the fallback is a safe upper bound.
  return typeof Buffer !== 'undefined' ? Buffer.byteLength(value, 'utf8') : value.length * 2;
}

function l1Drop(key: string): void {
  const entry = L1.get(key);
  if (!entry) return;
  l1Bytes -= entry.size;
  L1.delete(key);
}

function l1EvictUntilWithinLimits(): void {
  while (L1.size > L1_MAX || l1Bytes > L1_MAX_BYTES) {
    const oldest = L1.keys().next().value;
    if (oldest === undefined) break;
    l1Drop(oldest);
  }
}

function l1Get<T>(key: string): T | null {
  const entry = L1.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    l1Drop(key);
    return null;
  }
  // Refresh LRU position
  L1.delete(key);
  L1.set(key, entry);
  return entry.value as T;
}

function l1Set(key: string, value: unknown, ttlSec: number, size: number): void {
  l1Drop(key);
  // Oversized payloads would dominate the process heap; keep them in L2 only.
  if (size > L1_MAX_VALUE_BYTES) return;
  L1.set(key, { value, expires: Date.now() + ttlSec * 1000, size });
  l1Bytes += size;
  l1EvictUntilWithinLimits();
}

/** Drop a key from the local L1 cache (used after writes). */
export function l1Delete(key: string): void {
  l1Drop(key);
}

/** Diagnostics for health endpoints and tests. */
export function l1Stats(): { entries: number; bytes: number } {
  return { entries: L1.size, bytes: l1Bytes };
}


// ─── JSON cache (L1 → L2 → producer) ───────────────────────────────────────

/** Read a JSON value from L1, then L2. Returns null when absent/unavailable. */
export async function getCachedJson<T>(key: string): Promise<T | null> {
  const local = l1Get<T>(key);
  if (local !== null) return local;

  const results = await pipeline([['GET', key]]);
  const raw = results?.[0];
  if (typeof raw !== 'string') return null;

  try {
    const parsed = JSON.parse(raw) as T;
    // Short L1 TTL — L2 stays the authority for cross-instance freshness
    l1Set(key, parsed, 60, byteLength(raw));
    return parsed;
  } catch {
    return null;
  }
}

/** Write a JSON value to L1 + L2 with a TTL (seconds). Never throws. */
export async function setCachedJson(key: string, value: unknown, ttlSec: number): Promise<void> {
  // Serialize once: the same string feeds the L1 byte budget and the L2 SET.
  const serialized = JSON.stringify(value);
  l1Set(key, value, ttlSec, byteLength(serialized));
  // Single SET ... EX command: no separate EXPIRE that could fail and leave
  // a TTL-less key behind (docs/BACKEND-AUDIT-2026-11.md F050).
  await pipeline([['SET', key, serialized, 'EX', ttlSec]]);
}

// In-flight origin loads — collapses stampedes on the same key.
const inflight = new Map<string, Promise<unknown>>();

/**
 * Cache-aside read: L1 → L2 → `producer()`. The producer result is written to
 * both layers. Concurrent callers for the same key share one producer run.
 */
export async function cachedJson<T>(
  key: string,
  ttlSec: number,
  producer: () => Promise<T>
): Promise<T> {
  const cached = await getCachedJson<T>(key);
  if (cached !== null) return cached;

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const run = (async () => {
    try {
      const value = await producer();
      if (value !== null && value !== undefined) {
        await setCachedJson(key, value, ttlSec);
      }
      return value;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, run);
  return run;
}

/** Delete keys from both layers. Never throws. */
export async function kvDelete(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  for (const key of keys) l1Drop(key);
  await pipeline(keys.map((key) => ['DEL', key]));
}

// ─── Distributed counters (rate limiting) ──────────────────────────────────

/**
 * Atomically increment `key` and return the new count.
 * Sets the window TTL on first increment (fixed window).
 * Returns null when Redis is unavailable — callers must fall back locally.
 */
export async function incrWithWindow(key: string, windowSec: number): Promise<number | null> {
  // Atomic window setup: `SET NX EX` creates the key WITH its TTL only when
  // it does not exist; `INCR` then counts. Previously INCR ran first and a
  // failed EXPIRE left the key without a TTL — permanently locking the
  // rate-limited action for that IP (docs/BACKEND-AUDIT-2026-11.md F050).
  const results = await pipeline([
    ['SET', key, 0, 'NX', 'EX', windowSec],
    ['INCR', key],
  ]);
  if (!results) return null;

  const count = results[1];
  if (typeof count !== 'number') return null;

  return count;
}

/** Diagnostics for health endpoints and the test suite. */
export async function kvHealth(): Promise<{ enabled: boolean; ok: boolean; latencyMs: number | null }> {
  if (!kvEnabled()) return { enabled: false, ok: false, latencyMs: null };

  const started = Date.now();
  const results = await pipeline([['PING']]);
  return {
    enabled: true,
    ok: results?.[0] === 'PONG',
    latencyMs: Date.now() - started,
  };
}
