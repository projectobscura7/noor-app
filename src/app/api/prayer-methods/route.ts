import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { PRAYER_METHODS } from '@/lib/prayer-times';
import { cachedJson } from '@/lib/kv';

export const maxDuration = 30;

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ methods: PRAYER_METHODS, source: 'static' });
  }

  try {
    const methods = await cachedJson('prayer-methods:public', 3600, async () => {
      const rows = await db.prayerMethod.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, displayName: true, params: true },
      });
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        displayName: r.displayName,
        params: r.params,
      }));
    });

    return NextResponse.json(
      { methods: methods ?? PRAYER_METHODS, source: methods ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ methods: PRAYER_METHODS, source: 'static' });
  }
}