/**
 * D6 — Shared response-cache headers for read-only proxy endpoints.
 *
 * The in-process/Redis cache (`lib/kv.ts`) saves the *upstream* fetch, but every
 * request still reaches a serverless function. These headers let Vercel's edge
 * CDN (or any reverse proxy) serve repeated reads without invoking Node at all:
 *
 *   max-age               → short browser cache (repeat views/navigation)
 *   s-maxage              → how long the CDN may reuse the response
 *   stale-while-revalidate → serve slightly stale data while refreshing
 *
 * Without `max-age`, browsers revalidate on every navigation even though the
 * CDN may hold the response. Keep the browser TTL short: a minute of staleness
 * is acceptable for public reading data and makes back/forward navigation free.
 *
 * Only apply to endpoints whose response depends solely on the request URL
 * (never on cookies, auth, or the request body).
 */

const BROWSER_MAX_AGE_SEC = 60;

/** Cache headers for a URL-keyed read-only JSON endpoint. */
export function cdnCacheHeaders(ttlSec: number): Record<string, string> {
  const ttl = Math.max(1, Math.floor(ttlSec));
  const browserMaxAge = Math.min(ttl, BROWSER_MAX_AGE_SEC);
  return {
    'Cache-Control': `public, max-age=${browserMaxAge}, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`,
  };
}

/** Never cache: per-user, mutating, or authenticated responses. */
export const NO_STORE: Record<string, string> = { 'Cache-Control': 'no-store' };
