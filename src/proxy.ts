import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import { isLocaleAgnosticPath, routing } from './i18n/routing';
import { proxy as requestProxy } from '@/lib/request-proxy';
import { ensureInitialized } from '@/lib/app-init';

const intlMiddleware = createMiddleware(routing);

let initPromise: Promise<void> | null = null;

/**
 * Next 16 runs the proxy AGAIN for the internal target of a rewrite. next-intl
 * rewrites localized URLs (`/ru/блог` → `/ru/blog`); on the second pass it sees
 * the internal path and redirects back to the localized one — an infinite
 * 307 loop. Marking the request lets the second pass render the route instead.
 */
const INTERNAL_REWRITE_HEADER = 'x-noor-internal-rewrite';

/**
 * Next 16 renamed `middleware.ts` to `proxy.ts`; the proxy runs on the Node.js
 * runtime by default, which is what the app-init and next-intl plugins need.
 */
export default async function proxy(request: NextRequest) {
  // Second pass over an internal rewrite — serve the route as-is.
  if (request.headers.get(INTERNAL_REWRITE_HEADER) === '1') {
    return NextResponse.next();
  }

  // App init (job queue + scheduled tasks) — lazily on first request.
  if (!initPromise) {
    initPromise = ensureInitialized().catch((err) => {
      initPromise = null; // never cache a rejected promise (F055)
      throw err;
    });
  }
  try {
    await initPromise;
  } catch {
    // Init is best-effort; never block traffic on it.
  }

  // Request-id correlation for the API.
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return requestProxy(request);
  }

  // Email confirmation links carry no locale prefix; render the root page
  // instead of 307-ing to a non-existent `/en/newsletter/verify`.
  if (isLocaleAgnosticPath(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  // next-intl copies request headers into its rewrite response, so the marker
  // survives into the second invocation. Record the URL locale for the root
  // layout (server-rendered lang/dir) before next-intl rewrites the path.
  const markedHeaders = new Headers(request.headers);
  markedHeaders.set(INTERNAL_REWRITE_HEADER, '1');
  const firstSegment = request.nextUrl.pathname.split('/')[1] || '';
  const locale = (routing.locales as readonly string[]).includes(firstSegment)
    ? firstSegment
    : routing.defaultLocale;
  markedHeaders.set('x-noor-locale', locale);
  const markedRequest = new NextRequest(request, { headers: markedHeaders });
  return intlMiddleware(markedRequest);
}

export const config = {
  matcher: ['/((?!_next|_vercel|.*\\..*).*)', '/api/:path*'],
};
