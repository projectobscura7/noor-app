import { NextRequest, NextResponse } from 'next/server';
import { PRAYER_API_URL } from '@/lib/api-config';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';

const log = createLogger('prayer-times');

// D6: upstream API + parsing fits comfortably in 30s
export const maxDuration = 30;

const METHOD_MAP: Record<string, number> = {
  mwl: 3, isna: 2, egyptian: 5, umm_al_qura: 4, karachi: 1,
  algerian: 5, turkish: 13, tehran: 7, moroccan: 5, jakim: 11, uiof: 12, muis: 11,
};

function asrSchool(asrMethod: string): number {
  return asrMethod === 'Hanafi' ? 1 : 0;
}

/** 1-hour freshness for prayer times (D1: L1 process cache → L2 shared Redis). */
const CACHE_TTL_SEC = 60 * 60;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = parseFloat(searchParams.get('latitude') || '41.7');
  const lon = parseFloat(searchParams.get('longitude') || '44.8');
  const method = searchParams.get('method') || 'mwl';
  const asrMethod = searchParams.get('asrMethod') || "Shafi'i";
  const date = searchParams.get('date') || '';

  const cacheKey = `prayer-times:${lat.toFixed(2)}:${lon.toFixed(2)}:${method}:${asrMethod}:${date || 'current'}`;

  // Cache hit (shared across instances when Redis is configured)
  const cached = await getCachedJson<unknown>(cacheKey);
  if (cached) return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });


  const aladhanMethod = METHOD_MAP[method] ?? 3;
  const school = asrSchool(asrMethod);
  const dateParam = date ? `/${date}` : '/current';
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
      } : null,
      meta: { method: meta?.method?.name || '', timezone: meta?.timezone || '' },
      source: 'aladhan',
    };

    // Store in both cache layers
    await setCachedJson(cacheKey, result, CACHE_TTL_SEC);

    return NextResponse.json(result, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('upstream failed', { error });
    return NextResponse.json({ error: 'Failed to fetch prayer times', details: String(error) }, { status: 502 });
  }
}