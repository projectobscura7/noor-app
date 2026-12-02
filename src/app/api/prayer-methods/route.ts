import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { PRAYER_METHODS, type PrayerCalcMethod } from '@/lib/prayer-times';
import { cachedJson } from '@/lib/kv';
import { ensurePrayerMethods } from '@/lib/seed-helpers';

export const maxDuration = 30;

const STATIC_BY_ID = new Map(PRAYER_METHODS.map((method) => [method.id, method]));

/**
 * DB rows keep the calculation details inside `params` (seeded from the
 * static list). Flatten them back into the `PrayerCalcMethod` shape the app
 * consumes — returning only `{ id, name, displayName, params }` left the
 * settings UI with undefined shortName/angles.
 */
function toPublicMethod(row: {
  id: string;
  name: string;
  displayName: string;
  params: unknown;
}): PrayerCalcMethod & { displayName: string; params: unknown } {
  const params = (row.params && typeof row.params === 'object' ? row.params : {}) as Partial<PrayerCalcMethod>;
  const base = STATIC_BY_ID.get(row.id);

  const hasIshaMinutes = typeof params.ishaMinutes === 'number';
  const ishaMinutes = hasIshaMinutes ? params.ishaMinutes : base?.ishaMinutes;
  const rawIshaAngle =
    params.ishaAngle === null
      ? null
      : typeof params.ishaAngle === 'number'
        ? params.ishaAngle
        : (base?.ishaAngle ?? null);
  // Neither an angle nor minutes would render "undefinedmin" in Settings and
  // makes the calculation fall back to 17° anyway — expose that same default.
  const ishaAngle = rawIshaAngle === null && ishaMinutes === undefined ? 17 : rawIshaAngle;

  return {
    id: row.id,
    // Admin-editable columns win over the seeded params blob.
    name: row.name || params.name || row.displayName || row.id,
    shortName: row.displayName || params.shortName || base?.shortName || row.id,
    fajrAngle: typeof params.fajrAngle === 'number' ? params.fajrAngle : (base?.fajrAngle ?? 18),
    ishaAngle,
    ...(ishaMinutes !== undefined ? { ishaMinutes } : {}),
    description: params.description || base?.description || '',
    displayName: row.displayName,
    params: row.params,
  };
}

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ methods: PRAYER_METHODS, source: 'static' });
  }

  try {
    // A fresh/restored DB has no rows until this runs once per process.
    await ensurePrayerMethods();
    const methods = await cachedJson('prayer-methods:public:v2', 3600, async () => {
      const rows = await db.prayerMethod.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, displayName: true, params: true },
      });
      // Empty ⇒ null ⇒ static fallback and no negative cache entry.
      return rows.length > 0 ? rows.map(toPublicMethod) : null;
    });

    return NextResponse.json(
      { methods: methods ?? PRAYER_METHODS, source: methods ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ methods: PRAYER_METHODS, source: 'static' });
  }
}