import { NextRequest, NextResponse } from 'next/server';
import { PRAYER_API_URL } from '@/lib/api-config';

const METHOD_MAP: Record<string, number> = {
  mwl: 3, isna: 2, egyptian: 5, umm_al_qura: 4, karachi: 1,
  algerian: 5, turkish: 13, tehran: 7, moroccan: 5, jakim: 11, uiof: 12, muis: 11,
};

function asrSchool(asrMethod: string): number {
  return asrMethod === 'Hanafi' ? 1 : 0;
}

// ── Server-side cache (1 hour TTL, LRU, max 1000) ──
const CACHE = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 60 * 60 * 1000;
const CACHE_MAX = 1000;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const lat = parseFloat(searchParams.get('latitude') || '41.7');
  const lon = parseFloat(searchParams.get('longitude') || '44.8');
  const method = searchParams.get('method') || 'mwl';
  const asrMethod = searchParams.get('asrMethod') || "Shafi'i";
  const date = searchParams.get('date') || '';

  const cacheKey = `pt:${lat.toFixed(2)}:${lon.toFixed(2)}:${method}:${asrMethod}:${date || 'current'}`;

  // Cache hit
  const cached = CACHE.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    CACHE.delete(cacheKey);
    CACHE.set(cacheKey, cached);
    return NextResponse.json(cached.data);
  }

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

    // Store in cache
    if (CACHE.size >= CACHE_MAX) {
      const oldest = CACHE.keys().next().value;
      if (oldest) CACHE.delete(oldest);
    }
    CACHE.set(cacheKey, { data: result, timestamp: Date.now() });

    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch prayer times', details: String(error) }, { status: 502 });
  }
}