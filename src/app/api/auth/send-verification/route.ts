import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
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
import { padAuthResponse } from '@/lib/auth-timing';

const log = createLogger('auth/send-verification');
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const response = await handleSendVerification(req);
  await padAuthResponse(startedAt);
  return response;
}

async function handleSendVerification(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`verify:send:${ip}`, { limit: 3, windowMs: 60_000 }))) {
      return apiRateLimited('Too many requests. Please wait a minute.');
    }
    if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
      return apiError('Email delivery is not configured. Please try again later.', 503);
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
        return apiError('Invalid or expired token', 400);
      }
      if (verificationToken.user.emailVerified) {
        return apiError('Email already verified', 400);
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
          return apiError('Verification email could not be sent. Please try again later.', 502);
        }
      }
    } else if (email) {
      // Original flow: resend by email
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return apiError('Invalid email address', 400);
      }

      const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
      if (!user) {
        return NextResponse.json({ success: true });
      }

      if (user.emailVerified) {
        return apiError('Email already verified', 400);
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
          return apiError('Verification email could not be sent. Please try again later.', 502);
        }
      }
    } else {
      return apiError('Email or token required', 400);
    }

    return NextResponse.json({
      success: true,
      ...(devVerificationUrl ? { devVerificationUrl } : {}),
    });
  } catch (err) {
    console.error('[send-verification] error:', err);
    return apiError('Failed to send verification email', 500);
  }
}