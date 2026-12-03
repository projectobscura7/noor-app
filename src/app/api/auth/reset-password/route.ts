import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { z } from 'zod';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashToken } from '@/lib/tokens';
import { hashPassword } from '@/lib/password';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/reset-password');
export const maxDuration = 30;

const schema = z.object({
  token: z.string().min(1).max(256),
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!(await checkRateLimit(`reset:check:${ip}`, { limit: 10, windowMs: 60_000 }))) {
      return apiRateLimited('Too many requests. Please wait a minute.');
    }

    const parsed = await parseJsonBody(req, schema);
    if (!parsed.success) {
      return apiError('Invalid token or password', 400);
    }
    const { token, password } = parsed.data;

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

    const passwordHash = await hashPassword(password);

    // Atomic claim (F035): the conditional updateMany is the authoritative
    // guard — two concurrent requests cannot both redeem the token.
    const claimed = await db.$transaction(async (tx) => {
      const claim = await tx.passwordResetToken.updateMany({
        where: { id: resetToken.id, used: false, expires: { gt: new Date() } },
        data: { used: true },
      });
      if (claim.count === 0) return false;
      await tx.user.update({
        where: { id: resetToken.userId },
        data: { passwordHash },
      });
      return true;
    });

    if (!claimed) {
      return apiError('Reset link has expired or was already used', 400);
    }

    // Password reset invalidates every existing session (F040).
    await db.userSession.updateMany({
      where: { userId: resetToken.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ success: true, message: 'Password reset successfully' });
  } catch (err) {
    log.error('reset-password failed', { error: err });
    return apiError('Failed to reset password', 500);
  }
}
