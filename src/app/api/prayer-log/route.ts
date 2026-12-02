import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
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
    // Additional per-day details tracked by the offline client.
    sunnah: z.number().int().min(0).max(50).optional(),
    quranPages: z.number().int().min(0).max(1000).optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

/** GET prayer log for a date range. Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 *  Scoped to the caller (session user or signed anonymous device id). */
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
    const owner = await resolveDataOwner(userId);
    const where: {
      userId?: string | null;
      anonymousId?: string | null;
      date?: { gte?: string; lte?: string };
    } = { ...owner };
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
    const parsed = await parseJsonBody(request, postSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { date } = parsed.data;
    const owner = await resolveDataOwner(userId);

    const data: {
      fajr?: boolean;
      dhuhr?: boolean;
      asr?: boolean;
      maghrib?: boolean;
      isha?: boolean;
      sunnah?: number;
      quranPages?: number;
      notes?: string;
    } = {};
    for (const prayer of PRAYERS) {
      const value = parsed.data[prayer];
      if (typeof value === 'boolean') data[prayer] = value;
    }
    if (typeof parsed.data.sunnah === 'number') data.sunnah = parsed.data.sunnah;
    if (typeof parsed.data.quranPages === 'number') data.quranPages = parsed.data.quranPages;
    if (typeof parsed.data.notes === 'string') data.notes = parsed.data.notes;

    // Atomic upsert on the non-null owner key (F261): anonymous uniqueness is
    // enforced by (date, anonymousId); users by (date, userId).
    if (owner.userId) {
      const record = await db.prayerLog.upsert({
        where: { date_userId: { date, userId: owner.userId } },
        create: {
          ...owner,
          date,
          fajr: data.fajr ?? false,
          dhuhr: data.dhuhr ?? false,
          asr: data.asr ?? false,
          maghrib: data.maghrib ?? false,
          isha: data.isha ?? false,
          sunnah: data.sunnah ?? 0,
          quranPages: data.quranPages ?? 0,
          notes: data.notes ?? '',
        },
        update: data,
      });
      return NextResponse.json(record, { headers: NO_STORE });
    }

    const record = await db.prayerLog.upsert({
      where: { date_anonymousId: { date, anonymousId: owner.anonymousId! } },
      create: {
        ...owner,
        date,
        fajr: data.fajr ?? false,
        dhuhr: data.dhuhr ?? false,
        asr: data.asr ?? false,
        maghrib: data.maghrib ?? false,
        isha: data.isha ?? false,
        sunnah: data.sunnah ?? 0,
        quranPages: data.quranPages ?? 0,
        notes: data.notes ?? '',
      },
      update: data,
    });

    return NextResponse.json(record, { headers: NO_STORE });
  } catch (error) {
    log.error('upsert failed', { error });
    return NextResponse.json({ error: 'Failed to save prayer log' }, { status: 500 });
  }
}
