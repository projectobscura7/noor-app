import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited, apiUnauthorized } from '@/lib/api-response';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('auth/sessions');
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return apiUnauthorized();
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`sessions:list:${ip}`, { limit: 30, windowMs: 60_000 }))) {
      return apiRateLimited();
    }

    const db = getDb();
    const sessions = await db.userSession.findMany({
      where: { userId },
      orderBy: { lastActive: 'desc' },
      select: {
        id: true,
        ip: true,
        userAgent: true,
        deviceInfo: true,
        location: true,
        lastActive: true,
        expiresAt: true,
        createdAt: true,
        revokedAt: true,
      },
    });

    return NextResponse.json({ sessions, currentSessionId: session?.user?.currentSessionId ?? null }, { headers: NO_STORE });
  } catch (err) {
    log.error('sessions GET failed', { error: err });
    return apiError('Failed to fetch sessions', 500);
  }
}

/**
 * DELETE on the collection = "revoke all other sessions".
 * The current session id comes from the JWT itself (auth.ts session callback),
 * not from a spoofable client header (F033).
 */
export async function DELETE(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return apiUnauthorized();
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`sessions:revoke_all:${ip}`, { limit: 5, windowMs: 3600_000 }))) {
      return apiRateLimited();
    }

    const currentSessionId = session?.user?.currentSessionId ?? undefined;
    const db = getDb();
    const result = await db.userSession.updateMany({
      where: {
        userId,
        id: currentSessionId ? { not: currentSessionId } : undefined,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    log.info('revoked all other sessions', { userId, count: result.count });
    return NextResponse.json({ success: true, message: 'All other sessions revoked', count: result.count });
  } catch (err) {
    log.error('sessions revoke-all failed', { error: err });
    return apiError('Failed to revoke sessions', 500);
  }
}
