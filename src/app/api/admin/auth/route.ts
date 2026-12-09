import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import {
  ADMIN_SESSION_COOKIE,
  ADMIN_TOKEN_TTL_MS,
  checkAdminAuth,
  validateAdminPassword,
  checkAdminLoginRateLimit,
} from '@/lib/admin-auth';
import { getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/auth');

// D6: credential check + token signing is fast; 30s is ample
export const maxDuration = 30;

/**
 * Lightweight session probe for the admin panel. The client persists its own
 * "authenticated" flag, which can outlive the HttpOnly cookie (8h TTL or an
 * ADMIN_TOKEN_VERSION rotation). Checking on mount avoids rendering the
 * dashboard and then logging out on the first 401.
 */
export async function GET(request: NextRequest) {
  return NextResponse.json(
    { authenticated: checkAdminAuth(request) },
    { headers: NO_STORE }
  );
}

export async function POST(request: NextRequest) {
  // Rate limiting — 5 attempts / minute / IP
  if (!(await checkAdminLoginRateLimit(getClientIp(request)))) {
    return apiRateLimited('Too many attempts. Please try again later.');
  }

  try {
    const body = await request.json();
    const { password } = body;

    if (!password || typeof password !== 'string') {
      return apiError('Password is required', 400);
    }

    const token = validateAdminPassword(password);
    if (token) {
      log.info('admin login ok', { ip: getClientIp(request) });
      // HttpOnly: the token is never readable from JavaScript (XSS cannot
      // exfiltrate the session). SameSite=Strict blocks cross-site CSRF.
      const response = NextResponse.json({ success: true });
      response.cookies.set({
        name: ADMIN_SESSION_COOKIE,
        value: token,
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        path: '/',
        maxAge: Math.floor(ADMIN_TOKEN_TTL_MS / 1000),
      });
      return response;
    }

    log.warn('admin login rejected', { ip: getClientIp(request) });
    return apiError('Invalid password', 401);
  } catch {
    return apiError('Invalid request', 400);
  }
}