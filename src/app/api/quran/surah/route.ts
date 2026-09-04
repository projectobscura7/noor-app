import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
const API_BASE = QURAN_API_BASE;

// Allowlist of permitted API path patterns to prevent open proxy abuse
const ALLOWED_PATH_PATTERNS = [
  /^surah\/\d+$/,
  /^surah\/\d+\/[a-z]{2}\.[\w.-]+$/,
  /^surah$/,
  /^quran\/uthmani$/,
  /^edition(\/.*)?$/,
  /^juz\/\d+\/[a-z]{2}\.[\w.-]+$/,
];

function isAllowedPath(path: string): boolean {
  return ALLOWED_PATH_PATTERNS.some(pattern => pattern.test(path));
}

const CACHE = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30; // 30 minutes
const CACHE_MAX_SIZE = 500; // Prevent unbounded memory growth

function getCached(key: string) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    return entry.data;
  }
  return null;
}

function setCache(key: string, data: unknown) {
  // Evict oldest entries if cache grows too large
  if (CACHE.size >= CACHE_MAX_SIZE) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(key, { data, timestamp: Date.now() });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get('path') || '';

  // Validate path against allowlist
  if (!isAllowedPath(path)) {
    return NextResponse.json(
      { code: 400, status: 'Bad Request', data: null },
      { status: 400 }
    );
  }

  const cacheKey = `quran:${path}`;
  const cached = getCached(cacheKey);
  if (cached) {
    return NextResponse.json(cached);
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
    setCache(cacheKey, data);
    return NextResponse.json(data);
  } catch (error) {
    console.error('Quran API proxy error:', error);
    return NextResponse.json(
      { code: 500, status: 'Internal Server Error', data: null },
      { status: 500 }
    );
  }
}