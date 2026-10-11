import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

async function getUserId(req: NextRequest): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIp(req);
    const body = await req.json();
    const { sessionId, revokeAll } = body;

    const db = getDb();

    if (revokeAll) {
      if (!(await checkRateLimit(`sessions:revoke_all:${ip}`, { limit: 5, windowMs: 3600_000 }))) {
        return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
      }

      // Revoke all sessions except the current one
      // Get current session from cookie/token
      const currentSessionId = req.headers.get('x-current-session-id') ?? undefined;

      await db.userSession.updateMany({
        where: {
          userId,
          id: currentSessionId ? { not: currentSessionId } : undefined,
          revokedAt: null,
        },
        data: { revokedAt: new Date() },
      });

      return NextResponse.json({ success: true, message: 'All other sessions revoked' });
    }

    if (!sessionId) {
      return NextResponse.json({ error: 'Session ID required' }, { status: 400 });
    }

    if (!(await checkRateLimit(`sessions:revoke:${ip}`, { limit: 20, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const session = await db.userSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 });
    }

    if (session.userId !== userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    if (session.revokedAt) {
      return NextResponse.json({ error: 'Session already revoked' }, { status: 400 });
    }

    await db.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ success: true, message: 'Session revoked' });
  } catch (err) {
    console.error('[sessions DELETE] error:', err);
    return NextResponse.json({ error: 'Failed to revoke session' }, { status: 500 });
  }
}