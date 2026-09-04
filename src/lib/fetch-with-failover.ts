/**
 * Shared fetch utility with CDN failover, timeouts, and an in-memory LRU cache.
 * Used by all audio/text proxy routes so a single CDN outage never breaks playback.
 */

interface FailoverOptions {
  /** Per-attempt timeout in ms */
  timeoutMs?: number;
  /** How many times to retry the full URL list */
  retries?: number;
  /** Use in-memory cache (keyed by URL) */
  useCache?: boolean;
}

interface CacheEntry {
  body: ArrayBuffer;
  contentType: string;
  contentLength: number;
  timestamp: number;
}

const CACHE = new Map<string, CacheEntry>();
const CACHE_MAX = 1000;
const CACHE_TTL = 60 * 60 * 1000; // 1 hour

function getCached(url: string): CacheEntry | null {
  const entry = CACHE.get(url);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL) {
    CACHE.delete(url);
    return null;
  }
  // Refresh LRU position
  CACHE.delete(url);
  CACHE.set(url, entry);
  return entry;
}

function setCache(url: string, entry: CacheEntry) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(url, entry);
}

/**
 * Fetch from a list of URLs in order. Returns the first successful response.
 * Falls back to the next URL on any failure (network error, timeout, 4xx/5xx).
 */
export async function fetchWithFailover(
  urls: string[],
  { timeoutMs = 10000, retries = 1, useCache = false }: FailoverOptions = {}
): Promise<{ body: ArrayBuffer; contentType: string; contentLength: number; url: string } | null> {
  if (urls.length === 0) return null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    for (const url of urls) {
      if (useCache) {
        const cached = getCached(url);
        if (cached) {
          return {
            body: cached.body,
            contentType: cached.contentType,
            contentLength: cached.contentLength,
            url,
          };
        }
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          headers: { 'User-Agent': 'NoorApp/1.0' },
          signal: controller.signal,
        });

        if (!response.ok) {
          // Try next URL
          continue;
        }

        const body = await response.arrayBuffer();
        const contentType = response.headers.get('Content-Type') || 'audio/mpeg';
        const contentLength = body.byteLength;

        if (useCache) {
          setCache(url, { body, contentType, contentLength, timestamp: Date.now() });
        }

        return { body, contentType, contentLength, url };
      } catch {
        // Timeout or network error — try next URL
        continue;
      } finally {
        clearTimeout(timer);
      }
    }
  }

  return null;
}
