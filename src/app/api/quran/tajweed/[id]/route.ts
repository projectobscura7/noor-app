import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
const API_BASE = QURAN_API_BASE;

const CACHE = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 60;
const CACHE_MAX = 114;

function getCached(key: string) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    CACHE.delete(key);
    CACHE.set(key, entry);
    return entry.data;
  }
  if (entry) CACHE.delete(key);
  return null;
}

function setCache(key: string, data: unknown) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(key, { data, timestamp: Date.now() });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const cacheKey = `tajweed:${id}`;
  const cached = getCached(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    const res = await fetch(`${API_BASE}/surah/${id}/quran-tajweed`, {
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      return NextResponse.json({ code: 404, status: 'Not Found' }, { status: 404 });
    }

    const result = await res.json();
    setCache(cacheKey, result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Tajweed fetch error:', error);
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 500 });
  }
}