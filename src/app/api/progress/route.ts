import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('progress');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const createSchema = z.object({
  surahNumber: z.coerce.number().int().min(1).max(114),
  ayahNumber: z.coerce.number().int().min(1),
});

/** Phase B4: progress is scoped to the session user (null bucket = legacy). */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();
  try {
    const progress = await db.readingProgress.findMany({
      where: { userId: userId ?? null },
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
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { surahNumber, ayahNumber } = parsed.data;

    // findFirst + update/create: SQLite compound-unique cannot upsert on NULL userId
    const existing = await db.readingProgress.findFirst({
      where: { surahNumber, ayahNumber, userId: userId ?? null },
    });
    if (existing) {
      await db.readingProgress.update({
        where: { id: existing.id },
        data: { readAt: new Date() },
      });
    } else {
      await db.readingProgress.create({
        data: { userId, surahNumber, ayahNumber },
      });
    }

    // LastRead: anonymous singleton ('last-read'), one row per user otherwise
    const lastReadId = userId ? `user-${userId}` : 'last-read';
    await db.lastRead.upsert({
      where: { id: lastReadId },
      create: { id: lastReadId, userId, surahNumber, ayahNumber },
      update: { surahNumber, ayahNumber },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('progress write failed', { error });
    return NextResponse.json({ error: 'Failed to save progress' }, { status: 500 });
  }
}
