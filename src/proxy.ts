/**
 * D4 — request correlation ids + app initialization (docs/BACKEND-AUDIT.md §10 Phase D).
 *
 * Next.js 16 file convention: `proxy.ts` (formerly `middleware.ts`). Runs on
 * every `/api/*` request and:
 *   1. ensures an `x-request-id` header (generated when the client/proxy did not
 *      supply one) and forwards it to the route handler,
 *   2. echoes it on the response so a user-visible error can be traced to server
 *      logs,
 *   3. emits one structured `api_request` line per request (debug level, so it
 *      stays silent unless LOG_LEVEL=debug).
 *   4. initializes background job queue and scheduled tasks on first request.
 *
 * The id is what `lib/logger.ts` scopes are expected to bind as `requestId`
 * when logging inside a handler.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createLogger, newRequestId } from '@/lib/logger';
import { ensureInitialized } from '@/lib/app-init';

const log = createLogger('api');
let initPromise: Promise<void> | null = null;

export const config = {
  matcher: '/api/:path*',
};

export async function proxy(request: NextRequest) {
  // Initialize app on first API request
  if (!initPromise) {
    initPromise = ensureInitialized();
  }
  await initPromise;

  const requestId = request.headers.get('x-request-id') || newRequestId();

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-request-id', requestId);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('x-request-id', requestId);

  log.debug('api_request', {
    requestId,
    method: request.method,
    path: request.nextUrl.pathname,
    ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null,
  });

  return response;
}
