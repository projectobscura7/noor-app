import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';
import { sendPasswordResetEmail } from '@/lib/email';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`reset:send:${ip}`, { limit: 3, windowMs: 3600_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const { email } = await req.json();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }

    const db = getDb();
    const user = await db.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user) {
      return NextResponse.json({ success: true });
    }

    if (!user.passwordHash) {
      return NextResponse.json({ error: 'This account uses social login. Sign in with Google or GitHub.' }, { status: 400 });
    }

    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);
    const expires = new Date(Date.now() + TOKEN_EXPIRY.PASSWORD_RESET);

    await db.passwordResetToken.deleteMany({ where: { userId: user.id } });
    await db.passwordResetToken.create({
      data: { token: tokenHash, email: user.email, userId: user.id, expires },
    });

    await sendPasswordResetEmail(user.email, user.name ?? 'User', plainToken);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('[forgot-password] error:', err);
    return NextResponse.json({ error: 'Failed to send reset email' }, { status: 500 });
  }
}