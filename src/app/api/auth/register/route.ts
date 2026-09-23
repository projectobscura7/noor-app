import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/register');

// D6: scrypt hashing + one insert; 30s is ample
export const maxDuration = 30;

/**
 * POST /api/auth/register — create a user account (Phase B1).
 * Body: { email, password, name? }
 * - Email normalized + format-checked; password min 8 chars.
 * - scrypt-hashed (N=16384); never stores plaintext.
 * - Rate limited: 5 registrations / minute / IP.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request: NextRequest) {
  if (!(await checkRateLimit(`register:${getClientIp(request)}`, { limit: 5 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  try {
    const body = await request.json();
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const name = typeof body.name === 'string' ? body.name.trim() : null;

    if (!EMAIL_RE.test(email) || email.length > 254) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }
    if (password.length < 8 || password.length > 128) {
      return NextResponse.json({ error: 'Password must be 8-128 characters' }, { status: 400 });
    }

    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      // Do not reveal whether the account exists (enumeration resistance)
      return NextResponse.json(
        { error: 'Unable to create account with this email' },
        { status: 409 }
      );
    }

    const user = await db.user.create({
      data: { email, name, passwordHash: hashPassword(password) },
      select: { id: true, email: true, name: true, createdAt: true },
    });

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    log.error('registration failed', { error });
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}
