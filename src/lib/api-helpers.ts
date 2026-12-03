import { NextResponse, type NextRequest } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { apiUnauthorized } from '@/lib/api-response';

/**
 * Shared guard for admin route handlers.
 *
 * Returns a ready-to-return 401 response, or null when the request carries a
 * valid admin cookie/Bearer token. Keeps the auth contract identical across
 * every admin route instead of each handler rebuilding the JSON response.
 */
export function requireAdmin(request: NextRequest): NextResponse | null {
  if (checkAdminAuth(request)) return null;
  return apiUnauthorized();
}
