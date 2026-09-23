/**
 * D6 — Shared response-cache headers for read-only proxy endpoints.
 *
 * The in-process/Redis cache (`lib/kv.ts`) saves the *upstream* fetch, but every
 * request still reaches a serverless function. These headers let Vercel's edge
 * CDN (or any reverse proxy) serve repeated reads without invoking Node at all:
 *
 *   s-maxage               → how long the CDN may reuse the response
 *   stale-while-revalidate → serve slightly stale data while refreshing
 *
 * Only apply to endpoints whose response depends solely on the request URL
 * (never on cookies, auth, or the request body).
 */

/** CDN cache headers for a URL-keyed read-only JSON endpoint. */
export function cdnCacheHeaders(ttlSec: number): Record<string, string> {
  const ttl = Math.max(1, Math.floor(ttlSec));
  return {
    'Cache-Control': `public, s-maxage=${ttl}, stale-while-revalidate=${ttl * 2}`,
  };
}

/** Never cache: per-user, mutating, or authenticated responses. */
export const NO_STORE: Record<string, string> = { 'Cache-Control': 'no-store' };
