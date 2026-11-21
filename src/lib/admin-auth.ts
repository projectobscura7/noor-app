import { NextRequest } from 'next/server';
import { createHmac, timingSafeEqual } from 'crypto';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { isPlaceholderValue } from '@/lib/env';

/**
 * Admin authentication — hardened (Phase A4 / Nov 2026).
 *
 * - Credentials come ONLY from env; there are no development fallbacks and
 *   template placeholders (`change-me`, `noor2024`, …) are treated as unset.
 * - Browser sessions use an HttpOnly, SameSite=Strict cookie (8 h TTL); the
 *   token is never exposed to JavaScript. Bearer tokens remain accepted for
 *   API clients and tests.
 * - Issued tokens are HMAC-SHA256 signed, versioned (`ADMIN_TOKEN_VERSION`,
 *   rotate to revoke every session) and expire after 8 hours.
 * - Signature comparison uses crypto.timingSafeEqual.
 * - Login attempts are rate limited: 5 per minute per IP.
 */

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD?.trim() || '';
const ADMIN_SECRET = process.env.ADMIN_SECRET?.trim() || '';
/** Rotate this value to invalidate every outstanding admin session. */
const TOKEN_VERSION = process.env.ADMIN_TOKEN_VERSION?.trim() || '1';

export const ADMIN_SESSION_COOKIE = 'noor_admin_session';
export const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const TOKEN_PREFIX = 'noor.';

function isUsableCredential(value: string): boolean {
  return Boolean(value) && !isPlaceholderValue(value);
}

function adminConfigured(): boolean {
  return isUsableCredential(ADMIN_PASSWORD) && isUsableCredential(ADMIN_SECRET);
}

function sign(expMs: string): string {
  return createHmac('sha256', ADMIN_SECRET)
    .update(`${expMs}.${TOKEN_VERSION}`)
    .digest('hex');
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
  const exp = Date.now() + ADMIN_TOKEN_TTL_MS;
  return `${TOKEN_PREFIX}${exp}.${sign(String(exp))}`;
}

/** Validate a signed, expiring admin token. */
export function verifyAdminToken(token: string): boolean {
  if (!isUsableCredential(ADMIN_SECRET)) return false;
  if (!token.startsWith(TOKEN_PREFIX)) return false;
  const parts = token.slice(TOKEN_PREFIX.length).split('.');
  if (parts.length !== 2) return false;
  const [expStr, sig] = parts;
  const exp = parseInt(expStr, 10);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  return safeEqual(sig, sign(expStr));
}

/** Check if a request has valid admin authorization (Bearer or session cookie). */
export function checkAdminAuth(request: NextRequest): boolean {
  if (!adminConfigured()) return false;
  const auth = request.headers.get('authorization') || '';
  if (auth.startsWith('Bearer ')) {
    const token = auth.slice(7).trim();
    if (token && verifyAdminToken(token)) return true;
  }
  // `request.cookies` is absent on minimal test doubles.
  const cookieToken = request.cookies?.get?.(ADMIN_SESSION_COOKIE)?.value;
  return Boolean(cookieToken && verifyAdminToken(cookieToken));
}

/** Validate password and return a signed token (null if invalid). */
export function validateAdminPassword(password: string): string | null {
  if (!adminConfigured()) return null;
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

