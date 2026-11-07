import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendPasswordResetEmail } from '@/lib/email';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/forgot-password');
export const maxDuration = 30;

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`reset:send:${ip}`, { limit: 3, windowMs: 3600_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }
    const { email } = parsed.data;

    const db = getDb();
    const user = await db.user.findUnique({ where: { email } });
    // F038/M2: identical response for unknown users and social-login accounts —
    // the old "This account uses social login" error revealed existence.
    if (!user || !user.passwordHash) {
      return NextResponse.json({ success: true });
    }

    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);
    const expires = new Date(Date.now() + TOKEN_EXPIRY.PASSWORD_RESET);

    await db.passwordResetToken.deleteMany({ where: { userId: user.id } });
    await db.passwordResetToken.create({
      data: { token: tokenHash, email: user.email, userId: user.id, expires },
    });

    try {
      await sendPasswordResetEmail(user.email, user.name ?? 'User', plainToken);
    } catch (error) {
      const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
      log.warn('reset email failed', { error });
      log.info('password reset link (email failed)', {
        url: `${appUrl}/reset-password?token=${encodeURIComponent(plainToken)}`,
      });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    log.error('forgot-password failed', { error: err });
    return NextResponse.json({ error: 'Failed to send reset email' }, { status: 500 });
  }
}
