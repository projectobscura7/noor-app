import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

/** GET prayer log for a date range. Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(request: NextRequest) {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }

  const { searchParams } = new URL(request.url);
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  // Validate date shapes to avoid garbage in the query
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if ((from && !dateRe.test(from)) || (to && !dateRe.test(to))) {
    return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
  }

  try {
    const where: { date?: { gte?: string; lte?: string } } = {};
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
  if (!checkRateLimit(`prayer-log:${getClientIp(request)}`, { limit: 30 })) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false });
  }

  try {
    const body = await request.json();
    const { date } = body;

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
    }

    const data: Record<string, boolean> = { date };
    for (const prayer of PRAYERS) {
      if (typeof body[prayer] === 'boolean') data[prayer] = body[prayer];
    }

    const log = await db.prayerLog.upsert({
      where: { date },
      update: data,
      create: data as { date: string; fajr: boolean; dhuhr: boolean; asr: boolean; maghrib: boolean; isha: boolean },
    });

    return NextResponse.json(log);
  } catch (error) {
    console.error('Prayer log upsert error:', error);
    return NextResponse.json({ error: 'Failed to save prayer log' }, { status: 500 });
  }
}
