import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashToken } from '@/lib/tokens';
import { sendWelcomeEmail } from '@/lib/email';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/verify-email');
export const maxDuration = 30;

const schema = z.object({
  token: z.string().min(1).max(256),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`verify:check:${ip}`, { limit: 10, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }

    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }
    const { token } = parsed.data;

    const tokenHash = hashToken(token);
    const db = getDb();

    const verificationToken = await db.emailVerificationToken.findUnique({
      where: { token: tokenHash },
      include: { user: true },
    });

    if (!verificationToken) {
      return NextResponse.json({ error: 'Invalid or expired verification link' }, { status: 400 });
    }
    if (verificationToken.used) {
      return NextResponse.json({ error: 'This verification link has already been used' }, { status: 400 });
    }
    if (new Date() > verificationToken.expires) {
      return NextResponse.json({ error: 'Verification link has expired. Request a new one.' }, { status: 400 });
    }

    // Atomic claim (F035): conditional updateMany prevents double redemption.
    const claimed = await db.$transaction(async (tx) => {
      const claim = await tx.emailVerificationToken.updateMany({
        where: { id: verificationToken.id, used: false, expires: { gt: new Date() } },
        data: { used: true },
      });
      if (claim.count === 0) return false;
      await tx.user.update({
        where: { id: verificationToken.userId },
        data: { emailVerified: new Date() },
      });
      return true;
    });

    if (!claimed) {
      return NextResponse.json({ error: 'Verification link has expired or was already used' }, { status: 400 });
    }

    // Welcome email is best-effort: the account IS verified even if this
    // fails (previously a mail failure returned 500 after success).
    try {
      await sendWelcomeEmail(verificationToken.user.email, verificationToken.user.name ?? 'User');
    } catch (err) {
      log.warn('welcome email failed after successful verification', { error: err });
    }

    return NextResponse.json({ success: true, message: 'Email verified successfully' });
  } catch (err) {
    log.error('verify-email failed', { error: err });
    return NextResponse.json({ error: 'Failed to verify email' }, { status: 500 });
  }
}
