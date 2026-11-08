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
    const response = await fetch(url, {
      next: { revalidate: 3600 },
      headers: { 'Accept': 'application/json' },
    });

    if (!response.ok) {
      return NextResponse.json(
        { code: 404, status: 'Not Found', data: null },
        { status: response.status }
      );
    }

    const data = await response.json();
    await setCachedJson(cacheKey, data, CACHE_TTL_SEC);
    return NextResponse.json(data, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('proxy failed', { path, error });
    return NextResponse.json(
      { code: 500, status: 'Internal Server Error', data: null },
      { status: 500 }
    );
  }
}