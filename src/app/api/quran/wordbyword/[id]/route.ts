import { NextRequest, NextResponse } from 'next/server';
import { QURAN_API_BASE } from '@/lib/api-config';
import { cachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';

const log = createLogger('quran/wordbyword');

// D6: word-by-word payloads are fetched upstream; 30s is ample
export const maxDuration = 30;

/** D1: shared L1 → L2 (Redis) cache — 30 minutes, matches the previous local TTL. */
const CACHE_TTL_SEC = 30 * 60;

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
  // Sanitize the language edition to keep cache keys bounded
  const safeLang = /^[a-z]{2}\.word$/.test(lang) ? lang : 'en.word';
  const cacheKey = `wordbyword:${surahNumber}:${safeLang}`;

  try {
    const data = await cachedJson<unknown>(cacheKey, CACHE_TTL_SEC, async () => {
      const response = await fetch(`${QURAN_API_BASE}/surah/${surahNumber}/${safeLang}`, {
        next: { revalidate: 1800 },
      });
      if (!response.ok) {
        throw Object.assign(new Error('Upstream failed'), { upstreamStatus: response.status });
      }
      return response.json();
    });

    return NextResponse.json(data, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    const status = (error as { upstreamStatus?: number }).upstreamStatus ?? 500;
    log.error('word-by-word failed', { id, error });
    return NextResponse.json(
      { error: 'Failed to fetch word-by-word data' },
      { status }
    );
  }
}
