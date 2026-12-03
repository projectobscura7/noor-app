import { NextResponse } from 'next/server';

/**
 * ARCH-05 — one error envelope for API routes.
 *
 * Every API route reports failures as `{ error: string }`; centralizing the
 * construction keeps status/body pairing consistent across the ~40 route
 * files instead of letting each handler rebuild `NextResponse.json(...)`.
 *
 * Success payloads keep their route-specific shapes and are returned with
 * `NextResponse.json` directly.
 */

/** `{ error }` with an explicit status. */
export function apiError(message: string, status: number, init?: ResponseInit): NextResponse {
  return NextResponse.json({ error: message }, { ...init, status });
}

/** `{ error, details }` for validation and other machine-readable failures. */
export function apiErrorWithDetails(
  message: string,
  details: unknown,
  status: number,
  init?: ResponseInit
): NextResponse {
  return NextResponse.json({ error: message, details }, { ...init, status });
}

/** 429 — keep the message identical across routes unless a route says more. */
export function apiRateLimited(message = 'Too many requests'): NextResponse {
  return apiError(message, 429);
}

/** 503 — admin routes fall back to static data when Postgres is unreachable. */
export function apiDatabaseUnavailable(): NextResponse {
  return apiError('Database not available', 503);
}

/** 401 — shared by admin/token guards. */
export function apiUnauthorized(message = 'Unauthorized'): NextResponse {
  return apiError(message, 401);
}

/** 404. */
export function apiNotFound(message = 'Not found'): NextResponse {
  return apiError(message, 404);
}
