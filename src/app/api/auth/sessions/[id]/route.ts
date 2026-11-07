import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/sessions/[id]');
export const maxDuration = 30;

/**
 * Revoke a single session by id (route param, NOT body — F033/F079).
 * Enforced on the next request via the jwt callback in lib/auth.ts.
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    if (!id || typeof id !== 'string' || id.length > 64) {
      return NextResponse.json({ error: 'Invalid session id' }, { status: 400 });
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`sessions:revoke:${ip}`, { limit: 20, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const db = getDb();
    const target = await db.userSession.findUnique({ where: { id } });

    if (!target) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    if (target.userId !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    if (target.revokedAt) {
      return NextResponse.json({ error: 'Session already revoked' }, { status: 400 });
    }

    await db.userSession.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ success: true, message: 'Session revoked' });
  } catch (err) {
    log.error('session revoke failed', { error: err });
    return NextResponse.json({ error: 'Failed to revoke session' }, { status: 500 });
  }
}
