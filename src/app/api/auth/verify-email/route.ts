import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { verifyToken, hashToken } from '@/lib/tokens';
import { sendWelcomeEmail } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`verify:check:${ip}`, { limit: 10, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }

    const { token } = await req.json();
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }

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

    await db.$transaction([
      db.user.update({
        where: { id: verificationToken.userId },
        data: { emailVerified: new Date() },
      }),
      db.emailVerificationToken.update({
        where: { id: verificationToken.id },
        data: { used: true },
      }),
    ]);

    await sendWelcomeEmail(verificationToken.user.email, verificationToken.user.name ?? 'User');

    return NextResponse.json({ success: true, message: 'Email verified successfully' });
  } catch (err) {
    console.error('[verify-email] error:', err);
    return NextResponse.json({ error: 'Failed to verify email' }, { status: 500 });
  }
}