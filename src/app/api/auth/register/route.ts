import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendVerificationEmail } from '@/lib/email';

const log = createLogger('auth/register');

export const maxDuration = 30;

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(128),
  name: z.string().trim().min(1).max(100).optional(),
});

export async function POST(request: NextRequest) {
  if (!(await checkRateLimit(`register:${getClientIp(request)}`, { limit: 5 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { email, password, name } = parsed.data;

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

    // Best-effort: the account is created even if mail fails (L2).
    // Dev fallback: print the verification link so local signups can always
    // be completed even when the email provider is misconfigured.
    try {
      await sendVerificationEmail(user.user.email, user.user.name ?? 'User', user.token);
    } catch (error) {
      const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
      log.warn('verification email failed after successful registration', { error });
      log.info('verification link (email failed)', {
        url: `${appUrl}/verify-email?token=${encodeURIComponent(user.token)}`,
      });
    }

    return NextResponse.json({ user: user.user }, { status: 201 });
  } catch (error) {
    log.error('registration failed', { error });
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}