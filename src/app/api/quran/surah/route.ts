import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/surah');

// D6: upstream Quran API is fast; 30s is ample
export const maxDuration = 30;

// Allowlist of permitted API path patterns to prevent open proxy abuse.
// Keep each pattern anchored and bound — `edition` in particular must not
// accept arbitrary segments (path traversal / open-proxy).
const ALLOWED_PATH_PATTERNS = [
  /^surah\/\d{1,3}$/,
  /^surah\/\d{1,3}\/[a-z]{2}\.[\w.-]{1,64}$/,
  // Core Arabic text edition used by the offline "Arabic Uthmani Text"
  // download (it has no language-code prefix, so the pattern above misses it).
  /^surah\/\d{1,3}\/quran-uthmani$/,
  /^surah$/,
  /^quran\/uthmani$/,
  /^edition$/,
  /^edition\/[a-zA-Z0-9._-]{1,64}$/,
  /^juz\/\d{1,3}\/[a-z]{2}\.[\w.-]{1,64}$/,
];

const MAX_PATH_LENGTH = 200;

function isAllowedPath(path: string): boolean {
  if (!path || path.length > MAX_PATH_LENGTH) return false;
  return ALLOWED_PATH_PATTERNS.some(pattern => pattern.test(path));
}

/** 30-minute freshness (D1: L1 process cache → L2 shared Redis). */
const CACHE_TTL_SEC = 30 * 60;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const path = (searchParams.get('path') || '').slice(0, MAX_PATH_LENGTH);

  // Validate path against allowlist
  if (!isAllowedPath(path)) {
    return NextResponse.json(
      { code: 400, status: 'Bad Request', data: null },
      { status: 400 }
    );
  }

  const cacheKey = `quran-list:${path}`;
  const cached = await getCachedJson<unknown>(cacheKey);
  if (cached) {
    return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  }

  try {
    const url = `${API_BASE}/${path}`;
    // `no-store`: Next's fetch cache would keep a 200-status error body for an
    // hour. Successful payloads are cached in kv + CDN below.
    const response = await fetch(url, {
      cache: 'no-store',
      headers: { 'Accept': 'application/json' },
    });

    if (!response.ok) {
      // 404 stays 404; upstream rate limits / outages are a gateway problem,
      // not a client rate limit — surface them as 502.
      const status = response.status === 404 ? 404 : 502;
      log.warn('upstream non-ok', { path, upstreamStatus: response.status });
      return NextResponse.json(
        { code: status === 404 ? 404 : 502, status: 'Upstream unavailable', data: null },
        { status }
      );
    }

    const data = await response.json();
    // alquran.cloud can return HTTP 200 with a body-level error code.
    if (data && typeof data.code === 'number' && data.code !== 200) {
      const status = data.code === 404 ? 404 : 502;
      log.warn('upstream body error', { path, bodyCode: data.code });
      return NextResponse.json(data, { status });
    }

    await setCachedJson(cacheKey, data, CACHE_TTL_SEC);
    return NextResponse.json(data, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('proxy failed', { path, error });
    return NextResponse.json(
      { code: 502, status: 'Upstream unavailable', data: null },
      { status: 502 }
    );
  }
}