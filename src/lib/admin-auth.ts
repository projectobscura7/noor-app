import { NextRequest } from 'next/server';

// ⚠️ Change these in production! Set ADMIN_PASSWORD and ADMIN_TOKEN env vars.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'noor2024';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || 'noor-admin-token';

/** Check if a request has valid admin authorization */
export function checkAdminAuth(request: NextRequest): boolean {
  const auth = request.headers.get('authorization');
  return auth === `Bearer ${ADMIN_TOKEN}`;
}

/** Validate password and return token */
export function validateAdminPassword(password: string): string | null {
  if (password === ADMIN_PASSWORD) {
    return ADMIN_TOKEN;
  }
  return null;
}

/** Simple in-memory rate limiter for admin auth */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60_000; // 1 minute

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (entry.count >= MAX_ATTEMPTS) {
    return false;
  }

  entry.count++;
  return true;
}

export { ADMIN_TOKEN };
