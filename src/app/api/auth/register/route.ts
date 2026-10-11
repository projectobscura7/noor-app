import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendVerificationEmail } from '@/lib/email';

const log = createLogger('auth/register');

export const maxDuration = 30;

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
      if (existing.emailVerified) {
        return NextResponse.json(
          { error: 'An account with this email already exists' },
          { status: 409 }
        );
      }
      
      // Account exists but not verified - resend verification email
      const plainToken = generateToken();
      const tokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFICATION);

      await db.emailVerificationToken.deleteMany({ where: { userId: existing.id } });
      await db.emailVerificationToken.create({
        data: { token: tokenHash, email, userId: existing.id, expires },
      });

      await sendVerificationEmail(existing.email, existing.name ?? 'User', plainToken);

      return NextResponse.json({ 
        user: { id: existing.id, email: existing.email, name: existing.name },
        message: 'Verification email resent. Please check your inbox.'
      }, { status: 200 });
    }

    const passwordHash = await hashPassword(password);

    const user = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: { email, name, passwordHash },
        select: { id: true, email: true, name: true, createdAt: true },
      });

      const plainToken = generateToken();
      const tokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFICATION);

      await tx.emailVerificationToken.create({
        data: { token: tokenHash, email, userId: newUser.id, expires },
      });

      return { user: newUser, token: plainToken };
    });

    await sendVerificationEmail(user.user.email, user.user.name ?? 'User', user.token);

    return NextResponse.json({ user: user.user }, { status: 201 });
  } catch (error) {
    log.error('registration failed', { error });
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}