import { NextRequest, NextResponse } from 'next/server';
import { QURAN_API_BASE } from '@/lib/api-config';

const cache = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 30 * 60 * 1000; // 30 minutes
const CACHE_MAX = 114;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const surahNumber = parseInt(id);

  if (isNaN(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return NextResponse.json({ error: 'Invalid surah number' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const lang = searchParams.get('lang') || 'en.word';
  const cacheKey = `wordbyword-${surahNumber}-${lang}`;

  // Check cache (LRU refresh)
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    cache.delete(cacheKey);
    cache.set(cacheKey, cached);
    return NextResponse.json(cached.data);
  }
  if (cached) cache.delete(cacheKey);

  try {
    const response = await fetch(
      `${QURAN_API_BASE}/surah/${surahNumber}/${lang}`,
      { next: { revalidate: 1800 } }
    );

    if (!response.ok) {
      return NextResponse.json({ error: 'Failed to fetch word-by-word data' }, { status: response.status });
    }

    const data = await response.json();

    // Cache the response
    if (cache.size >= CACHE_MAX) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(cacheKey, { data, timestamp: Date.now() });

    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: 'Failed to fetch word-by-word data' }, { status: 500 });
  }
}