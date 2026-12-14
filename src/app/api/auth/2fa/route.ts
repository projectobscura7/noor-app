import { NextResponse } from 'next/server';
import { apiDatabaseUnavailable, apiError, apiUnauthorized } from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { getDb, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { getTwoFactorSession } from '@/lib/two-factor-server';

const log = createLogger('auth/2fa');

export const maxDuration = 30;

/** GET /api/auth/2fa — current enrollment status for the signed-in user. */
export async function GET() {
  const session = await getTwoFactorSession();
  if (!session) return apiUnauthorized();
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const user = await getDb().user.findUnique({
      where: { id: session.userId },
      select: { twoFactorEnabled: true, twoFactorSecret: true },
    });
    if (!user) return apiError('User not found', 404);
    return NextResponse.json(
      {
        enabled: Boolean(user.twoFactorEnabled),
        pending: Boolean(user.twoFactorSecret) && !user.twoFactorEnabled,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('status failed', { error });
    return apiError('Failed to load two-factor status', 500);
  }
}
