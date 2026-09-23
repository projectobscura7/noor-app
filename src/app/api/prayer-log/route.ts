import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('prayer-log');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** GET prayer log for a date range. Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 *  Phase B4: scoped to the session user (null bucket = legacy anonymous). */
export async function GET(request: NextRequest) {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }
  const userId = await getSessionUserId();

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  // Validate date shapes to avoid garbage in the query
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
  }

  try {
    const where: {
      userId?: string | null;
      date?: { gte?: string; lte?: string };
    } = { userId: userId ?? null };
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = from;
      if (to) where.date.lte = to;
    }

    // A7 fix: apply the from/to filter (was parsed but never used)
    const logs = await db.prayerLog.findMany({
      where,
      orderBy: { date: 'desc' },
    });
    return NextResponse.json(logs);
  } catch {
    return NextResponse.json([]);
  }
}

/** POST: upsert a day's prayer log. Body: { date, fajr, dhuhr, asr, maghrib, isha } */
export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 30/min)
  if (!(await checkRateLimit(`prayer-log:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false });
  }
  const userId = await getSessionUserId();

  try {
    const body = await request.json();
    const { date } = body;

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
    }

    const data: Record<string, boolean> = {};
    for (const prayer of PRAYERS) {
      if (typeof body[prayer] === 'boolean') data[prayer] = body[prayer];
    }

    // findFirst + update/create: compound-unique (date,userId) can't upsert on NULL
    const existing = await db.prayerLog.findFirst({
      where: { date, userId: userId ?? null },
    });

    if (existing) {
      const log = await db.prayerLog.update({ where: { id: existing.id }, data });
      return NextResponse.json(log);
    }

    const log = await db.prayerLog.create({
      data: {
        userId,
        date,
        fajr: data.fajr ?? false,
        dhuhr: data.dhuhr ?? false,
        asr: data.asr ?? false,
        maghrib: data.maghrib ?? false,
        isha: data.isha ?? false,
      } as { userId: string | null; date: string; fajr: boolean; dhuhr: boolean; asr: boolean; maghrib: boolean; isha: boolean },
    });

    return NextResponse.json(log);
  } catch (error) {
    log.error('upsert failed', { error });
    return NextResponse.json({ error: 'Failed to save prayer log' }, { status: 500 });
  }
}
