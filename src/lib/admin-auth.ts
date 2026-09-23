import { NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

/**
 * Admin authentication — hardened (Phase A4).
 *
 * - Credentials come ONLY from env. In production, missing env vars disable
 *   admin access instead of falling back to known defaults.
 * - Issued tokens are HMAC-SHA256 signed and expire (default 24 h).
 * - Signature comparison uses crypto.timingSafeEqual.
 * - Login attempts are rate limited: 5 per minute per IP.
 */

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'noor2024');
const ADMIN_SECRET = process.env.ADMIN_SECRET || process.env.ADMIN_TOKEN || (process.env.NODE_ENV === 'production' ? '' : 'noor-admin-token');

const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const TOKEN_PREFIX = 'noor.';

function sign(data: string): string {
  return createHmac('sha256', ADMIN_SECRET).update(data).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Still do a comparison to keep timing roughly constant.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

/** Issue a signed, expiring admin token. */
export function issueAdminToken(): string {
  const exp = Date.now() + TOKEN_TTL_MS;
  return `${TOKEN_PREFIX}${exp}.${sign(String(exp))}`;
}

/** Validate a signed, expiring admin token. */
export function verifyAdminToken(token: string): boolean {
  if (!ADMIN_SECRET) return false;
  if (!token.startsWith(TOKEN_PREFIX)) return false;
  const parts = token.slice(TOKEN_PREFIX.length).split('.');
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = parseInt(expStr, 10);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return safeEqual(sig, sign(expStr));
}

/** Check if a request has valid admin authorization. */
export function checkAdminAuth(request: NextRequest): boolean {
  if (!ADMIN_SECRET || !ADMIN_PASSWORD) return false;
  const auth = request.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  return verifyAdminToken(auth.slice(7).trim());
}

/** Validate password and return a signed token (null if invalid). */
export function validateAdminPassword(password: string): string | null {
  if (!ADMIN_PASSWORD || !ADMIN_SECRET) return null;
  if (!safeEqual(password, ADMIN_PASSWORD)) return null;
  return issueAdminToken();
}

/**
 * Rate-limit helper for admin login.
 * Phase D1: distributed when Redis is configured, local otherwise.
 */
export async function checkAdminLoginRateLimit(ip: string): Promise<boolean> {
  return checkRateLimit(`admin-login:${ip}`, { limit: 5, windowMs: 60_000 });
}

export { checkRateLimit, getClientIp };

