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
import { checkRateLimit } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';
import {
  decryptTwoFactorPayload,
  encryptTwoFactorPayload,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyTotpCode,
} from '@/lib/two-factor';
import {
  getTwoFactorSession,
  twoFactorError,
  twoFactorJson,
} from '@/lib/two-factor-server';

const log = createLogger('auth/2fa/enable');
export const maxDuration = 30;

const schema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Enter the 6-digit code from your authenticator app'),
  })
  .strict();

/**
 * POST /api/auth/2fa/enable — verify the pending TOTP secret with a live code,
 * turn 2FA on, generate backup codes (returned once; stored hashed) and revoke
 * the other sessions.
 */
export async function POST(request: NextRequest) {
  const session = await getTwoFactorSession();
  if (!session) return apiUnauthorized();
  if (!(await checkRateLimit(`2fa:enable:${session.userId}`, { limit: 10, windowMs: 5 * 60_000 }))) {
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
      select: { twoFactorEnabled: true, twoFactorSecret: true },
    });
    if (!user) return apiError('User not found', 404);
    if (user.twoFactorEnabled) {
      return twoFactorError('ALREADY_ENABLED', 'Two-factor authentication is already enabled', 409);
    }
    const pendingSecret = user.twoFactorSecret;
    const payload = decryptTwoFactorPayload(pendingSecret);
    if (!pendingSecret || !payload) {
      return twoFactorError(
        'NO_PENDING_SETUP',
        'Start two-factor setup before verifying a code',
        400
      );
    }
    if (!verifyTotpCode(payload.secret, parsed.data.code)) {
      return twoFactorError('INVALID_CODE', 'Invalid verification code', 400);
    }

    const recoveryCodes = generateRecoveryCodes();
    const encrypted = encryptTwoFactorPayload({
      secret: payload.secret,
      recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
    });

    // Compare-and-swap on the exact pending secret, then revoke the other
    // sessions in the SAME transaction. Two tabs racing to enable cannot both
    // succeed (the loser gets 409 instead of silently invalid recovery codes),
    // and a stale enable can never overwrite a concurrent disable.
    const enabled = await db.$transaction(async (tx) => {
      const updated = await tx.user.updateMany({
        where: {
          id: session.userId,
          twoFactorEnabled: false,
          twoFactorSecret: pendingSecret,
        },
        data: { twoFactorEnabled: true, twoFactorSecret: encrypted },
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
    if (!enabled) {
      return twoFactorError(
        'CONFLICT',
        'Two-factor setup changed. Reload the page and try again.',
        409
      );
    }

    log.info('two-factor enabled', { userId: session.userId });
    return twoFactorJson({ enabled: true, recoveryCodes });
  } catch (error) {
    log.error('enable failed', { error });
    return apiError('Failed to enable two-factor authentication', 500);
  }
}
