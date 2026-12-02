import { NextRequest, NextResponse } from 'next/server';
import { PRAYER_API_URL } from '@/lib/api-config';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('prayer-times');

// D6: upstream API + parsing fits comfortably in 30s
export const maxDuration = 30;

// Aladhan method ids (https://aladhan.com/calculation-methods):
// 19 = Algeria, 21 = Morocco, 17 = JAKIM (Malaysia). These previously
// pointed at Egyptian (5) / Singapore (11), returning wrong core timings.
const METHOD_MAP: Record<string, number> = {
  mwl: 3, isna: 2, egyptian: 5, umm_al_qura: 4, karachi: 1,
  algerian: 19, turkish: 13, tehran: 7, moroccan: 21, jakim: 17, uiof: 12, muis: 11,
};

function asrSchool(asrMethod: string): number {
  return asrMethod === 'Hanafi' ? 1 : 0;
}

/** 1-hour freshness for prayer times (D1: L1 process cache → L2 shared Redis). */
const CACHE_TTL_SEC = 60 * 60;

export async function GET(request: NextRequest) {
  // Bounds upstream calls and Redis key growth for arbitrary coordinates.
  if (!(await checkRateLimit(`prayer-times:${getClientIp(request)}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const lat = parseFloat(searchParams.get('latitude') || '41.7');
  const lon = parseFloat(searchParams.get('longitude') || '44.8');
  const methodParam = searchParams.get('method') || 'mwl';
  const asrMethod = searchParams.get('asrMethod') || "Shafi'i";
  const date = searchParams.get('date') || '';

  // Validate inputs before they reach the cache key or the upstream URL
  if (isNaN(lat) || lat < -90 || lat > 90) {
    return NextResponse.json({ error: 'Invalid latitude' }, { status: 400 });
  }
  if (isNaN(lon) || lon < -180 || lon > 180) {
    return NextResponse.json({ error: 'Invalid longitude' }, { status: 400 });
  }
  // Accept method slugs ('mwl', 'isna', ...) or raw Aladhan numeric codes (the
  // client store sends the numeric code, e.g. 3 = MWL).
  const numericMethod = Number(methodParam);
  const aladhanMethod =
    METHOD_MAP[methodParam] ??
    (Number.isInteger(numericMethod) && numericMethod >= 1 && numericMethod <= 23 ? numericMethod : 3);
  if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isRealDate(date))) {
    return NextResponse.json({ error: 'Invalid date (expected YYYY-MM-DD)' }, { status: 400 });
  }
  const school = asrSchool(asrMethod);

  // JSON-encoded key: raw strings joined by ':' previously allowed collisions
  // (e.g. method=x&asrMethod=Hanafi&date=z:q vs method=x&asrMethod=Hanafi:z&date=q).
  // v2 invalidates entries cached before the upstream date-format fix (those
  // requests silently returned 2021 timings for a 2026 date).
  // v3 invalidates entries cached before the Algerian/Moroccan/JAKIM method
  // ids were corrected (v2 entries for those slugs contain wrong timings).
  const cacheKey = `prayer-times:v3:${JSON.stringify({ lat: lat.toFixed(2), lon: lon.toFixed(2), method: aladhanMethod, school, date: date || 'current' })}`;

  // Cache hit (shared across instances when Redis is configured)
  const cached = await getCachedJson<unknown>(cacheKey);
  if (cached) return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });

  // Aladhan's path date is DD-MM-YYYY even though the client contract (and the
  // cache key) is YYYY-MM-DD. Passing ISO through silently returns the wrong
  // day (Aladhan parses "2026-11-21" as 21-11-2021).
  const dateParam = date
    ? `/${date.split('-').reverse().join('-')}`
    : '/current';
  const url = `${PRAYER_API_URL}/timings${dateParam}?latitude=${lat}&longitude=${lon}&method=${aladhanMethod}&school=${school}&shafaq=general`;

  try {
    const res = await fetch(url, { cache: 'no-store', headers: { 'Accept': 'application/json' } });
    if (!res.ok) throw new Error(`Aladhan API returned ${res.status}`);
    const data = await res.json();
    if (data.code !== 200 || !data.data?.timings) throw new Error('Invalid Aladhan response');

    const timings = data.data.timings;
    const hijri = data.data.date?.hijri;
    const meta = data.data.meta;

    function to12h(time24: string): string {
      const [h, m] = time24.split(':').map(Number);
      if (isNaN(h) || isNaN(m)) return time24;
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
      return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
    }

    const result = {
      timings: {
        fajr: to12h(timings.Fajr), sunrise: to12h(timings.Sunrise),
        dhuhr: to12h(timings.Dhuhr), asr: to12h(timings.Asr),
        maghrib: to12h(timings.Maghrib), isha: to12h(timings.Isha),
      },
      hijri: hijri ? {
        day: hijri.day, month: hijri.month?.en || '', year: hijri.year,
        formatted: `${hijri.day} ${hijri.month?.en || ''} ${hijri.year} AH`,
        full: `${hijri.day} ${hijri.month?.en || ''} ${hijri.year}`,
        fullAr: `${hijri.day} ${hijri.month?.ar || ''} ${hijri.year} هـ`,
      } : null,
      meta: { method: meta?.method?.name || '', timezone: meta?.timezone || '' },
      source: 'aladhan',
    };

    // Store in both cache layers
    await setCachedJson(cacheKey, result, CACHE_TTL_SEC);

    return NextResponse.json(result, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('upstream failed', { error });
    return NextResponse.json({ error: 'Failed to fetch prayer times' }, { status: 502 });
  }
}

function isRealDate(value: string): boolean {
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}