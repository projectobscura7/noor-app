/**
 * Request correlation ids for /api/* requests.
 *
 * NOTE (docs/BACKEND-AUDIT-2026-11.md F048): this module used to follow the
 * "Next.js 16 proxy.ts convention" — which Next 15 never loads. It is now
 * imported by src/middleware.ts (the only middleware file Next 15 reads) and
 * keeps a light, edge-safe footprint: app initialization moved to
 * src/instrumentation.ts (nodejs runtime, real server startup).
 *
 * For every /api/* request it:
 *   1. ensures an `x-request-id` header (generated when the client/proxy did
 *      not supply one) and forwards it to the route handler,
 *   2. echoes it on the response so a user-visible error can be traced to
 *      server logs,
 *   3. emits one structured `api_request` line per request (debug level, so it
 *      stays silent unless LOG_LEVEL=debug).
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createLogger, newRequestId } from '@/lib/logger';

const log = createLogger('api');

export const config = {
  matcher: '/api/:path*',
};

export async function proxy(request: NextRequest) {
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
