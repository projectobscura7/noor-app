import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendVerificationEmail } from '@/lib/email';
import {
  buildVerificationUrl,
  isEmailConfigured,
} from '@/lib/email-shared';
import { createLogger } from '@/lib/logger';
import { readJsonBody } from '@/lib/read-json';

const log = createLogger('auth/send-verification');
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`verify:send:${ip}`, { limit: 3, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }
    if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
      return NextResponse.json(
        { error: 'Email delivery is not configured. Please try again later.' },
        { status: 503 }
      );
    }

    const body = await readJsonBody<{ email?: unknown; token?: unknown }>(req);
    if (!body.ok) return body.response;
    // Only strings are meaningful here; a JSON number/object falls through to
    // the same validation path as a missing value.
    const email = typeof body.data.email === 'string' ? body.data.email : '';
    const token = typeof body.data.token === 'string' ? body.data.token : '';
    const db = getDb();
    let userEmail: string;
    let userName: string;
    let devVerificationUrl: string | undefined;

    if (token) {
      // Resend using existing verification token (from expired link)
      const tokenHash = hashToken(token);
      const verificationToken = await db.emailVerificationToken.findUnique({
        where: { token: tokenHash },
        include: { user: true },
      });
      if (!verificationToken) {
        return NextResponse.json({ error: 'Invalid or expired token' }, { status: 400 });
      }
      if (verificationToken.user.emailVerified) {
        return NextResponse.json({ error: 'Email already verified' }, { status: 400 });
      }
      userEmail = verificationToken.user.email;
      userName = verificationToken.user.name ?? 'User';
      
      // Generate new token and update
      const plainToken = generateToken();
      const newTokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFICATION);
      
      await db.emailVerificationToken.update({
        where: { id: verificationToken.id },
        data: { token: newTokenHash, expires },
      });

      try {
        await sendVerificationEmail(userEmail, userName, plainToken);
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') {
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
    } else if (email) {
      // Original flow: resend by email
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
      }

      const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
      if (!user) {
        return NextResponse.json({ success: true });
      }

      if (user.emailVerified) {
        return NextResponse.json({ error: 'Email already verified' }, { status: 400 });
      }

      userEmail = user.email;
      userName = user.name ?? 'User';
      
      const plainToken = generateToken();
      const tokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + TOKEN_EXPIRY.EMAIL_VERIFICATION);

      await db.emailVerificationToken.deleteMany({ where: { userId: user.id } });
      await db.emailVerificationToken.create({
        data: { token: tokenHash, email: user.email, userId: user.id, expires },
      });

      try {
        await sendVerificationEmail(userEmail, userName, plainToken);
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') {
          devVerificationUrl = buildVerificationUrl(plainToken);
          log.warn('verification email not delivered; returning development link', { error });
        } else {
          log.error('verification email failed (resend by email)', { error });
          return NextResponse.json(
            { error: 'Verification email could not be sent. Please try again later.' },
            { status: 502 }
          );
        }
      }
    } else {
      return NextResponse.json({ error: 'Email or token required' }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      ...(devVerificationUrl ? { devVerificationUrl } : {}),
    });
  } catch (err) {
    console.error('[send-verification] error:', err);
    return NextResponse.json({ error: 'Failed to send verification email' }, { status: 500 });
  }
}