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

const log = createLogger('auth/2fa/recovery-codes');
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
 * POST /api/auth/2fa/recovery-codes — replace all recovery codes. Requires a
 * live TOTP code; the previous codes stop working immediately.
 */
export async function POST(request: NextRequest) {
  const session = await getTwoFactorSession();
  if (!session) return apiUnauthorized();
  if (
    !(await checkRateLimit(`2fa:recovery:${session.userId}`, { limit: 5, windowMs: 15 * 60_000 }))
  ) {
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
    if (!user.twoFactorEnabled) {
      return twoFactorError('NOT_ENABLED', 'Two-factor authentication is not enabled', 400);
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
    if (!verifyTotpCode(payload.secret, parsed.data.code)) {
      return twoFactorError('INVALID_CODE', 'Invalid verification code', 400);
    }

    const recoveryCodes = generateRecoveryCodes();
    const encrypted = encryptTwoFactorPayload({
      secret: payload.secret,
      recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
    });
    // Guarded on the still-enabled payload we just verified: a stale request
    // cannot recreate a secret after a concurrent disable.
    const updated = await db.user.updateMany({
      where: {
        id: session.userId,
        twoFactorEnabled: true,
        twoFactorSecret: storedSecret,
      },
      data: { twoFactorSecret: encrypted },
    });
    if (updated.count === 0) {
      return twoFactorError(
        'CONFLICT',
        'Two-factor state changed. Reload the page and try again.',
        409
      );
    }

    log.info('recovery codes regenerated', { userId: session.userId });
    return twoFactorJson({ recoveryCodes });
  } catch (error) {
    log.error('recovery codes regeneration failed', { error });
    return apiError('Failed to regenerate recovery codes', 500);
  }
}
