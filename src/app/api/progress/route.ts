import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('progress');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const createSchema = z.object({
  surahNumber: z.coerce.number().int().min(1).max(114),
  ayahNumber: z.coerce.number().int().min(1),
});

/**
 * Progress is scoped to the caller: signed-in users by `userId`, anonymous
 * visitors by their signed device id (F031) — never a shared null bucket.
 */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const progress = await db.readingProgress.findMany({
      where: owner,
      orderBy: { readAt: 'desc' },
    });
    return NextResponse.json(progress, { headers: NO_STORE });
  } catch (error) {
    log.error('list failed', { error });
    return NextResponse.json({ error: 'Failed to load progress' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 60/min — progress updates are frequent)
  if (!(await checkRateLimit(`progress:${getClientIp(request)}`, { limit: 60 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  const userId = await getSessionUserId();
  try {
    const parsed = await parseJsonBody(request, createSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { surahNumber, ayahNumber } = parsed.data;
    const owner = await resolveDataOwner(userId);

    // Atomic upsert on the non-null owner key (F260): anonymous uniqueness is
    // enforced by (surahNumber, ayahNumber, anonymousId), users by the userId
    // compound key. No read-then-write race.
    if (owner.userId) {
      await db.readingProgress.upsert({
        where: {
          surahNumber_ayahNumber_userId: {
            surahNumber,
            ayahNumber,
            userId: owner.userId,
          },
        },
        create: { ...owner, surahNumber, ayahNumber },
        update: { readAt: new Date() },
      });
    } else {
      await db.readingProgress.upsert({
        where: {
          surahNumber_ayahNumber_anonymousId: {
            surahNumber,
            ayahNumber,
            anonymousId: owner.anonymousId!,
          },
        },
        create: { ...owner, surahNumber, ayahNumber },
        update: { readAt: new Date() },
      });
    }

    // LastRead: one row per owner. The id is derived from the owner so
    // anonymous visitors no longer overwrite one shared 'last-read' row.
    const lastReadId = owner.userId
      ? `user-${owner.userId}`
      : `anon-${owner.anonymousId}`;
    await db.lastRead.upsert({
      where: { id: lastReadId },
      create: {
        id: lastReadId,
        userId: owner.userId,
        anonymousId: owner.anonymousId,
        surahNumber,
        ayahNumber,
      },
      update: { surahNumber, ayahNumber },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('progress write failed', { error });
    return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 });
  }
}
