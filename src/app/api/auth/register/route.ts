import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendVerificationEmail } from '@/lib/email';
import {
  buildVerificationUrl,
  isEmailConfigured,
} from '@/lib/email-shared';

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
  // Fail before creating an account that can never be verified. In
  // development the route still works and returns a dev verification link.
  if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
    return NextResponse.json(
      { error: 'Email delivery is not configured. Registration is temporarily unavailable.' },
      { status: 503 }
    );
  }

  try {
    const parsed = await parseJsonBody(request, schema);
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

      // Account exists but is not verified. Whoever clicks the verification
      // link owns the inbox, so this registration is the authoritative claim:
      // replace the password (closes the pre-hijacking path where an attacker
      // registers the victim's email first) and rotate the token atomically.
      // The response deliberately never echoes the existing id/name.
      const passwordHash = await hashPassword(password);
      const plainToken = generateToken();
      const tokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFICATION);

      await db.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: existing.id },
          data: { passwordHash, ...(name ? { name } : {}) },
        });
        await tx.emailVerificationToken.deleteMany({ where: { userId: existing.id } });
        await tx.emailVerificationToken.create({
          data: { token: tokenHash, email, userId: existing.id, expires },
        });
      });

      log.info('unverified account claimed; password replaced', { userId: existing.id });

      let devVerificationUrl: string | undefined;
      try {
        await sendVerificationEmail(existing.email, name ?? existing.name ?? 'User', plainToken);
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') {
          // Any delivery failure (unconfigured, Resend testing-mode rejection,
          // provider outage) must still leave a usable path in development.
          devVerificationUrl = buildVerificationUrl(plainToken);
          log.warn('verification email not delivered; returning development link', { error });
        } else {
          log.error('verification email failed (resend)', { error });
          return NextResponse.json(
            { error: 'Verification email could not be sent. Please try again later.' },
            { status: 502 }
          );
        }
      }

      return NextResponse.json({
        message: 'Verification email sent. Please check your inbox.',
        ...(devVerificationUrl ? { devVerificationUrl } : {}),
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

    // Best-effort: the account is created even if mail fails. In development
    // return the verification link so local signups cannot dead-end; in
    // production surface a provider failure instead of pretending it succeeded.
    let devVerificationUrl: string | undefined;
    try {
      await sendVerificationEmail(user.user.email, user.user.name ?? 'User', user.token);
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        // Any delivery failure (unconfigured, Resend testing-mode rejection,
        // provider outage) must still leave a usable path in development.
        devVerificationUrl = buildVerificationUrl(user.token);
        log.warn('verification email not delivered; returning development link', { error });
      } else {
        log.error('verification email failed after successful registration', { error });
        return NextResponse.json(
          { error: 'Account created, but the verification email could not be sent. Please try again later.' },
          { status: 502 }
        );
      }
    }

    return NextResponse.json(
      { user: user.user, ...(devVerificationUrl ? { devVerificationUrl } : {}) },
      { status: 201 }
    );
  } catch (error) {
    log.error('registration failed', { error });
    return NextResponse.json({ error: 'Registration failed' }, { status: 500 });
  }
}