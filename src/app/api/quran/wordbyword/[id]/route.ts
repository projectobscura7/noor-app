import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { QURAN_COM_API_BASE } from '@/lib/api-config';
import { cachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import {
  MAX_WORD_BY_WORD_PAGES,
  QURAN_COM_WORD_FIELDS,
  WORD_BY_WORD_PAGE_SIZE,
  mapWordByWordVerses,
  normalizeWordByWordLanguage,
  type WordByWordLanguage,
  type WordByWordPayload,
} from '@/lib/word-by-word';

const log = createLogger('quran/wordbyword');

// D6: one upstream page plus the remaining pages in parallel
export const maxDuration = 30;

/** Word-by-word payloads are stable reading data — cache for a day. */
const CACHE_TTL_SEC = 24 * 60 * 60;
const UPSTREAM_TIMEOUT_MS = 8_000;

interface PageResult {
  verses: unknown[];
  totalPages: number;
}

async function fetchPage(
  surahNumber: number,
  language: WordByWordLanguage,
  page: number,
  signal: AbortSignal
): Promise<PageResult> {
  const url = new URL(`${QURAN_COM_API_BASE}/verses/by_chapter/${surahNumber}`);
  url.searchParams.set('words', 'true');
  url.searchParams.set('word_fields', QURAN_COM_WORD_FIELDS);
  url.searchParams.set('per_page', String(WORD_BY_WORD_PAGE_SIZE));
  url.searchParams.set('language', language);
  url.searchParams.set('page', String(page));

  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) {
    throw Object.assign(new Error('Upstream failed'), { upstreamStatus: response.status });
  }

  const json = (await response.json()) as {
    verses?: unknown;
    pagination?: { total_pages?: unknown };
  };
  if (!Array.isArray(json.verses) || json.verses.length === 0) {
    throw Object.assign(new Error('Invalid upstream payload'), { upstreamStatus: 502 });
  }

  const rawTotal = json.pagination?.total_pages;
  const totalPages =
    typeof rawTotal === 'number' && Number.isInteger(rawTotal) && rawTotal > 0
      ? rawTotal
      : 1;
  if (totalPages > MAX_WORD_BY_WORD_PAGES) {
    throw Object.assign(new Error('Unexpected pagination'), { upstreamStatus: 502 });
  }

  return { verses: json.verses, totalPages };
}

async function fetchVerses(
  surahNumber: number,
  language: WordByWordLanguage,
  signal: AbortSignal
): Promise<unknown[]> {
  const first = await fetchPage(surahNumber, language, 1, signal);
  if (first.totalPages === 1) return first.verses;

  const remaining = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, index) =>
      fetchPage(surahNumber, language, index + 2, signal)
    )
  );
  return [first.verses, ...remaining.map((page) => page.verses)].flat();
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const surahNumber = Number(id);

  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return apiError('Invalid surah number', 400);
  }

  if (
    !(await checkRateLimit(`wordbyword:${getClientIp(request)}`, {
      limit: 120,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }

  const { searchParams } = new URL(request.url);
  const language = normalizeWordByWordLanguage(searchParams.get('lang'));
  const cacheKey = `wordbyword:v2:${surahNumber}:${language}`;

  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  ]);

  try {
    const payload = await cachedJson<WordByWordPayload>(
      cacheKey,
      CACHE_TTL_SEC,
      async () => {
        const verses = await fetchVerses(surahNumber, language, signal);
        const mapped = mapWordByWordVerses(surahNumber, language, verses);
        if (mapped.ayahs.length === 0) {
          throw Object.assign(new Error('Empty word-by-word payload'), {
            upstreamStatus: 502,
          });
        }
        return mapped;
      }
    );

    return NextResponse.json(payload, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    if (request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    log.error('word-by-word failed', { id, language, error });
    return apiError('Failed to fetch word-by-word data', 502);
  }
}
