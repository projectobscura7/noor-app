import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashToken } from '@/lib/tokens';
import { readJsonBody } from '@/lib/read-json';

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`reset:validate:${ip}`, { limit: 10, windowMs: 60_000 }))) {
      return apiRateLimited('Too many requests. Please wait a minute.');
    }

    const body = await readJsonBody<{ token?: unknown }>(req);
    if (!body.ok) return body.response;
    const { token } = body.data;
    if (!token || typeof token !== 'string') {
      return apiError('Invalid token', 400);
    }

    const tokenHash = hashToken(token);
    const db = getDb();

    const resetToken = await db.passwordResetToken.findUnique({
      where: { token: tokenHash },
    });

    if (!resetToken) {
      return apiError('Invalid or expired reset link', 400);
    }

    if (resetToken.used) {
      return apiError('This reset link has already been used', 400);
    }

    if (new Date() > resetToken.expires) {
      return apiError('Reset link has expired. Request a new one.', 400);
    }

    return NextResponse.json({ success: true, valid: true });
  } catch (err) {
    console.error('[reset-password/validate] error:', err);
    return apiError('Failed to validate reset token', 500);
  }
}