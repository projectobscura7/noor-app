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
import {
  buildOtpAuthUri,
  encryptTwoFactorPayload,
  generateTotpSecret,
} from '@/lib/two-factor';
import {
  getTwoFactorSession,
  twoFactorError,
  twoFactorJson,
} from '@/lib/two-factor-server';

const log = createLogger('auth/2fa/setup');
export const maxDuration = 30;

const schema = z
  .object({
    password: z.string().min(1).max(200),
  })
  .strict();

/**
 * POST /api/auth/2fa/setup — re-authenticate with the account password, then
 * generate a fresh TOTP secret and store it (encrypted) as a pending
 * enrollment. The account is not protected until /enable verifies a code.
 */
export async function POST(request: NextRequest) {
  const session = await getTwoFactorSession();
  if (!session) return apiUnauthorized();
  if (!(await checkRateLimit(`2fa:setup:${session.userId}`, { limit: 10, windowMs: 60 * 60_000 }))) {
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
      select: { email: true, passwordHash: true, twoFactorEnabled: true },
    });
    if (!user) return apiError('User not found', 404);
    if (user.twoFactorEnabled) {
      return twoFactorError('ALREADY_ENABLED', 'Two-factor authentication is already enabled', 409);
    }
    if (!user.passwordHash) {
      return twoFactorError(
        'PASSWORD_REQUIRED',
        'Two-factor authentication requires a password account',
        400
      );
    }
    // Session + password re-authentication: a stolen session alone must not be
    // able to enroll an attacker's authenticator and lock the owner out.
    if (!(await verifyPassword(parsed.data.password, user.passwordHash))) {
      return twoFactorError('INCORRECT_PASSWORD', 'Incorrect password', 400);
    }

    const secret = generateTotpSecret();
    const encrypted = encryptTwoFactorPayload({ secret, recoveryCodeHashes: [] });

    // Guarded write: a setup request that raced an /enable must not overwrite
    // the enabled secret with a fresh pending one.
    const updated = await db.user.updateMany({
      where: { id: session.userId, twoFactorEnabled: false },
      data: { twoFactorSecret: encrypted },
    });
    if (updated.count === 0) {
      return twoFactorError('ALREADY_ENABLED', 'Two-factor authentication is already enabled', 409);
    }

    return twoFactorJson({
      secret,
      otpauthUri: buildOtpAuthUri({ secret, accountName: user.email }),
    });
  } catch (error) {
    log.error('setup failed', { error });
    return apiError('Failed to start two-factor setup', 500);
  }
}
