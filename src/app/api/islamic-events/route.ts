import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { ISLAMIC_EVENTS, getEventColor } from '@/lib/hijri-date';
import { cachedJson } from '@/lib/kv';
import { ensureIslamicEvents } from '@/lib/seed-helpers';

export const maxDuration = 30;

/** Static fallback shared by the no-DB, empty-table and error paths. */
function staticEvents() {
  return Object.entries(ISLAMIC_EVENTS).map(([key, def]) => {
    const [monthStr, dayStr] = key.split('-');
    return {
      id: `event-${key}`,
      hijriMonth: parseInt(monthStr, 10),
      hijriDay: parseInt(dayStr, 10),
      name: def.name,
      nameAr: null,
      type: def.type,
      color: getEventColor(def.type),
      description: def.description,
    };
  });
}

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ events: staticEvents(), source: 'static' });
  }

  try {
    // A fresh/restored DB has no rows until this runs once per process.
    await ensureIslamicEvents();
    const events = await cachedJson('islamic-events:public', 3600, async () => {
      const rows = await db.islamicEvent.findMany({
        where: { isActive: true },
        orderBy: [{ hijriMonth: 'asc' }, { hijriDay: 'asc' }],
        select: { id: true, hijriMonth: true, hijriDay: true, name: true, nameAr: true, type: true, color: true, description: true },
      });
      return rows.length > 0 ? rows : null; // static fallback, not negatively cached
    });

    return NextResponse.json(
      { events: events ?? staticEvents(), source: events ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ events: staticEvents(), source: 'static' });
  }
}