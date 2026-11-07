import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendVerificationEmail } from '@/lib/email';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/send-verification');
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`verify:send:${ip}`, { limit: 3, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }

    const { email, token } = await req.json();
    const db = getDb();
    let userEmail: string;
    let userName: string;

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
        const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        log.warn('verification email failed (resend)', { error });
        log.info('verification link (email failed)', {
          url: `${appUrl}/verify-email?token=${encodeURIComponent(plainToken)}`,
        });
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
        const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
        log.warn('verification email failed (resend by email)', { error });
        log.info('verification link (email failed)', {
          url: `${appUrl}/verify-email?token=${encodeURIComponent(plainToken)}`,
        });
      }
    } else {
      return NextResponse.json({ error: 'Email or token required' }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[send-verification] error:', err);
    return NextResponse.json({ error: 'Failed to send verification email' }, { status: 500 });
  }
}