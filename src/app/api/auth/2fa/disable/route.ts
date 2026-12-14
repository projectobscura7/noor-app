import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiRateLimited,
  apiUnauthorized,
} from '@/lib/api-response';
import { getDb, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { verifyPassword } from '@/lib/password';
import { checkRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';
import { decryptTwoFactorPayload, verifySecondFactor } from '@/lib/two-factor';
import {
  getTwoFactorSession,
  twoFactorError,
  twoFactorJson,
} from '@/lib/two-factor-server';

const log = createLogger('auth/2fa/disable');
export const maxDuration = 30;

const schema = z
  .object({
    password: z.string().min(1).max(200),
    code: z.string().trim().min(1).max(32),
  })
  .strict();

/**
 * POST /api/auth/2fa/disable — turn 2FA off. Requires the account password and
 * a live TOTP code (or one unused recovery code).
 */
export async function POST(request: NextRequest) {
  const session = await getTwoFactorSession();
  if (!session) return apiUnauthorized();
  if (!(await checkRateLimit(`2fa:disable:${session.userId}`, { limit: 10, windowMs: 5 * 60_000 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const parsed = await parseJsonBody(request, schema);
  if (!parsed.success) {
    return apiErrorWithDetails(
      'Invalid request',
      parsed.error.issues.map((issue) => issue.message),
      400
    );
  }

  try {
    const db = getDb();
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { passwordHash: true, twoFactorEnabled: true, twoFactorSecret: true },
    });
    if (!user) return apiError('User not found', 404);
    if (!user.twoFactorEnabled) {
      return twoFactorError('NOT_ENABLED', 'Two-factor authentication is not enabled', 400);
    }
    if (!user.passwordHash) {
      return twoFactorError(
        'PASSWORD_REQUIRED',
        'Two-factor authentication requires a password account',
        400
      );
    }

    const passwordOk = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordOk) {
      return twoFactorError('INCORRECT_PASSWORD', 'Incorrect password', 400);
    }

    const storedSecret = user.twoFactorSecret;
    const payload = decryptTwoFactorPayload(storedSecret);
    if (!storedSecret || !payload) {
      return twoFactorError(
        'TWO_FACTOR_UNAVAILABLE',
        'Two-factor configuration could not be verified',
        500
      );
    }
    if (!verifySecondFactor(payload, parsed.data.code).ok) {
      return twoFactorError('INVALID_CODE', 'Invalid verification code', 400);
    }

    // Compare-and-swap on the verified secret; the flag clear and the session
    // revocation commit atomically so a stale /enable or /recovery-codes write
    // cannot land after the disable, and a failed revocation never leaves the
    // account half-disabled.
    const disabled = await db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: session.userId,
          twoFactorEnabled: true,
          twoFactorSecret: storedSecret,
        },
        data: { twoFactorEnabled: false, twoFactorSecret: null },
      });
      if (updated.count === 0) return false;
      await tx.userSession.updateMany({
        where: {
          userId: session.userId,
          revokedAt: null,
          ...(session.currentSessionId ? { id: { not: session.currentSessionId } } : {}),
        },
        data: { revokedAt: new Date() },
      });
      return true;
    });
    if (!disabled) {
      return twoFactorError(
        'CONFLICT',
        'Two-factor state changed. Reload the page and try again.',
        409
      );
    }

    log.info('two-factor disabled', { userId: session.userId });
    return twoFactorJson({ enabled: false });
  } catch (error) {
    log.error('disable failed', { error });
    return apiError('Failed to disable two-factor authentication', 500);
  }
}
