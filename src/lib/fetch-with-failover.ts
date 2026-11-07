/**
 * Shared fetch utilities with CDN failover and timeouts.
 *
 * `fetchStreamWithFailover` (Phase D2) is the fetch helper used by all proxies:
 * an unbuffered pass-through for large payloads (audio, PDFs). The upstream body
 * is handed to the client as a Web ReadableStream, so multi-MB files never sit
 * in server memory and TTFB stays low. Range headers are forwarded so players
 * and PDF viewers can seek/resume.
 *
 * URLs are walked in order and the next CDN is tried on any failure (network
 * error, timeout, non-ok status), so a single CDN outage never breaks playback
 * or downloads. Small JSON payloads use the two-tier cache in `lib/kv.ts`
 * instead (L1 process LRU + L2 Redis) rather than buffering here.
 */

/** Result of a streaming failover fetch — body is passed through unbuffered. */
export interface StreamResult {
  body: ReadableStream<Uint8Array> | null;
  contentType: string;
  contentLength: number | null;
  /** Upstream status: 200 or 206 (partial content) */
  status: number;
  contentRange: string | null;
  acceptRanges: string | null;
  url: string;
}

export interface StreamFailoverOptions {
  /** Per-attempt timeout in ms (applies until headers are received) */
  timeoutMs?: number;
  /** How many times to retry the full URL list */
  retries?: number;
  /** Range header forwarded upstream (enables seeking/resume) */
  range?: string | null;
  /** Extra upstream headers */
  headers?: Record<string, string>;
}

/**
 * D2 — Streaming failover fetch (docs/BACKEND-AUDIT.md §10 Phase D).
 *
 * Same CDN failover semantics as any buffered fetch: URLs are walked in order
 * and the next one is tried on failure, but the upstream body is returned
 * **unbuffered**, so large files (audio, PDFs) never sit in server memory and
 * the client receives bytes as they arrive.
 *
 * Trade-off: once response headers have been accepted we can no longer switch
 * CDNs mid-body — a failure after that point surfaces to the client as a
 * truncated response (which players/PDF viewers retry).
 */
export async function fetchStreamWithFailover(
  urls: string[],
  { timeoutMs = 10000, retries = 1, range, headers = {} }: StreamFailoverOptions = {}
): Promise<StreamResult | null> {
  if (urls.length === 0) return null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    for (const url of urls) {
      const controller = new AbortController();
      // Only bound the time-to-headers; the body may legitimately stream longer.
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const requestHeaders: Record<string, string> = {
          'User-Agent': 'NoorApp/1.0',
          ...headers,
        };
        if (range) requestHeaders['Range'] = range;

        const response = await fetch(url, {
          headers: requestHeaders,
          signal: controller.signal,
          cache: 'no-store',
        });

        // 206 = partial content (Range satisfied); treat like 200
        if (!response.ok && response.status !== 206) {
          continue; // try next CDN
        }

        // Timeout must not abort the body once headers have arrived, otherwise
        // long streams would be cut off mid-transfer.
        clearTimeout(timer);

        const contentLengthHeader = response.headers.get('Content-Length');

        return {
          body: (response.body as ReadableStream<Uint8Array> | null) ?? null,
          contentType: response.headers.get('Content-Type') || 'application/octet-stream',
          contentLength: contentLengthHeader ? parseInt(contentLengthHeader, 10) : null,
          status: response.status === 206 ? 206 : 200,
          contentRange: response.headers.get('Content-Range'),
          acceptRanges: response.headers.get('Accept-Ranges'),
          url,
        };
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

/**
 * Simple fetch with basic caching for cache warming jobs.
 * Uses the same failover logic but returns the response as JSON/text.
 */
export async function fetchWithCache(url: string): Promise<Response | null> {
  // Relative URLs throw in Node — warm-cache payloads should be absolute
  // (job-queue.ts resolveAppUrl), but resolve here as defense in depth.
  const absolute = /^https?:\/\//i.test(url)
    ? url
    : `${(process.env.APP_URL || `http://localhost:3000`).replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(absolute, {
      headers: { 'User-Agent': 'NoorApp/1.0' },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (response.ok) return response;
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

