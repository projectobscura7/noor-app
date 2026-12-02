import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashToken } from '@/lib/tokens';
import { readJsonBody } from '@/lib/read-json';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`reset:validate:${ip}`, { limit: 10, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please wait a minute.' }, { status: 429 });
    }

    const body = await readJsonBody<{ token?: unknown }>(req);
    if (!body.ok) return body.response;
    const { token } = body.data;
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Invalid token' }, { status: 400 });
    }

    const tokenHash = hashToken(token);
    const db = getDb();

    const resetToken = await db.passwordResetToken.findUnique({
      where: { token: tokenHash },
    });

    if (!resetToken) {
      return NextResponse.json({ error: 'Invalid or expired reset link' }, { status: 400 });
    }

    if (resetToken.used) {
      return NextResponse.json({ error: 'This reset link has already been used' }, { status: 400 });
    }

    if (new Date() > resetToken.expires) {
      return NextResponse.json({ error: 'Reset link has expired. Request a new one.' }, { status: 400 });
    }

    return NextResponse.json({ success: true, valid: true });
  } catch (err) {
    console.error('[reset-password/validate] error:', err);
    return NextResponse.json({ error: 'Failed to validate reset token' }, { status: 500 });
  }
}