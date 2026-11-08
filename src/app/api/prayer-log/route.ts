import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('prayer-log');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

const dateRe = /^\d{4}-\d{2}-\d{2}$/;

const postSchema = z
  .object({
    date: z.string().regex(dateRe, 'Invalid date format (YYYY-MM-DD)'),
    fajr: z.boolean().optional(),
    dhuhr: z.boolean().optional(),
    asr: z.boolean().optional(),
    maghrib: z.boolean().optional(),
    isha: z.boolean().optional(),
  })
  .strict();

/** GET prayer log for a date range. Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 *  Phase B4: scoped to the session user (null bucket = legacy anonymous). */
export async function GET(request: NextRequest) {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  // Validate date shapes to avoid garbage in the query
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
    return NextResponse.json(logs, { headers: NO_STORE });
  } catch (error) {
    log.error('fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch prayer log' }, { status: 500 });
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
    const parsed = postSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { date } = parsed.data;

    const data: Record<string, boolean> = {};
    for (const prayer of PRAYERS) {
      const value = parsed.data[prayer];
      if (typeof value === 'boolean') data[prayer] = value;
    }

    // findFirst + update/create: compound-unique (date,userId) can't upsert on NULL
    const existing = await db.prayerLog.findFirst({
      where: { date, userId: userId ?? null },
    });

    if (existing) {
      const record = await db.prayerLog.update({ where: { id: existing.id }, data });
      return NextResponse.json(record, { headers: NO_STORE });
    }

    const record = await db.prayerLog.create({
      data: {
        userId,
        date,
        fajr: data.fajr ?? false,
        dhuhr: data.dhuhr ?? false,
        asr: data.asr ?? false,
        maghrib: data.maghrib ?? false,
        isha: data.isha ?? false,
      },
    });

    return NextResponse.json(record, { headers: NO_STORE });
  } catch (error) {
    log.error('upsert failed', { error });
    return NextResponse.json({ error: 'Failed to save prayer log' }, { status: 500 });
  }
}
