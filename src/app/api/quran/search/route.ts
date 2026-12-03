import { NextRequest, NextResponse } from 'next/server';
import { apiRateLimited } from '@/lib/api-response';

import { QURAN_API_BASE } from '@/lib/api-config';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/search');

// D6: upstream search + trimming fits comfortably in 30s
export const maxDuration = 30;

/** Search results are expensive upstream — cache them for 5 minutes (D2). */
const CACHE_TTL_SEC = 5 * 60;

export async function GET(request: NextRequest) {
  // Arbitrary query strings are part of the shared cache key; throttle before
  // they can mint unbounded upstream calls and Redis entries.
  if (!(await checkRateLimit(`quran-search:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') || '').trim().slice(0, 200);
  const lang = searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  const size = Math.min(50, Math.max(1, parseInt(searchParams.get('size') || '20', 10) || 20));

  if (!query) {
    return NextResponse.json({ code: 200, status: 'OK', data: [] }, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  }

  const cacheKey = `quran-search:${query}|${lang}|${size}`;
  // D2: L1 (process) → L2 (Redis) read-through cache
  const cached = await getCachedJson<{ code: number; status: string; data: unknown }>(cacheKey);
  if (cached) return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });

  try {
    const edition = lang === 'ar' ? 'quran-uthmani' : 'en.sahih';
    const url = `${API_BASE}/search/${encodeURIComponent(query)}/${edition}`;
    const response = await fetch(url, {
      next: { revalidate: 300 },
      headers: { 'Accept': 'application/json' },
    });

    // F058: an upstream outage is not "no results" — surface it accurately.
    if (!response.ok) {
      log.warn('upstream search failed', { status: response.status });
      return NextResponse.json({ code: response.status, status: 'Error' }, { status: 502 });
    }

    const data = await response.json();
    if (data.code !== 200) {
      log.warn('upstream search body error', { code: data.code });
      return NextResponse.json({ code: data.code, status: 'Error' }, { status: 502 });
    }
    // Limit results
    if (data.data?.matches) {
      data.data.matches = data.data.matches.slice(0, size);
    }
    await setCachedJson(cacheKey, data, CACHE_TTL_SEC);
    return NextResponse.json(data, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('search failed', { query, error });
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 502 });
  }
}