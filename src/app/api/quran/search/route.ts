import { NextRequest, NextResponse } from 'next/server';
import { apiRateLimited } from '@/lib/api-response';

import { QURAN_API_BASE, QURAN_COM_API_BASE } from '@/lib/api-config';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import { mapQuranComSearch } from '@/lib/quran-search-fallback';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/search');

// D6: upstream search + trimming fits comfortably in 30s
export const maxDuration = 30;

/** Search results are expensive upstream — cache them for 5 minutes (D2). */
const CACHE_TTL_SEC = 5 * 60;
/** Per-upstream timeout before trying the fallback / surfacing an error. */
const UPSTREAM_TIMEOUT_MS = 8_000;

/**
 * The upstream no longer supports per-edition search (`/search/{q}/{edition}`
 * returns 404 for everything), so we use the global endpoint and select the
 * edition the reader actually uses. Arabic results must come from a Quran text
 * edition: the global response also matches Arabic tafsirs, which are not
 * verses and must never be shown as results.
 */
const EN_PREFERRED = [
  'en.sahih',
  'en.yusufali',
  'en.hilali',
  'en.pickthall',
  'en.ahmedali',
] as const;
const AR_PREFERRED = ['quran-simple', 'quran-simple-clean', 'quran-uthmani'] as const;

interface UpstreamMatch {
  number: number;
  numberInSurah: number;
  text: string;
  surah?: { number?: number; name?: string; englishName?: string };
  edition?: { identifier?: string; language?: string; type?: string };
}

interface SearchData {
  count: number;
  matches: UpstreamMatch[];
}

function dedupeAndSort(matches: UpstreamMatch[]): UpstreamMatch[] {
  const seen = new Set<string>();
  const unique: UpstreamMatch[] = [];
  for (const match of matches) {
    const key = `${match.surah?.number ?? match.number}:${match.numberInSurah}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(match);
  }
  return unique.sort(
    (a, b) =>
      (a.surah?.number ?? 0) - (b.surah?.number ?? 0) ||
      a.numberInSurah - b.numberInSurah
  );
}

/** Pick one edition's matches, falling back to any matching edition kind. */
function selectMatches(matches: UpstreamMatch[], lang: 'en' | 'ar'): UpstreamMatch[] {
  const preferred = lang === 'ar' ? AR_PREFERRED : EN_PREFERRED;
  for (const identifier of preferred) {
    const selected = matches.filter((match) => match.edition?.identifier === identifier);
    if (selected.length > 0) return dedupeAndSort(selected);
  }

  // The preferred translation may have no hits for this query; accept any
  // edition of the right kind/language rather than reporting "no results".
  const fallback = matches.filter((match) =>
    lang === 'ar'
      ? match.edition?.language === 'ar' && match.edition?.type === 'quran'
      : match.edition?.language === 'en' && match.edition?.type === 'translation'
  );
  return dedupeAndSort(fallback);
}

function emptyResult(): NextResponse {
  return NextResponse.json(
    { code: 200, status: 'OK', data: { count: 0, matches: [] } },
    { headers: cdnCacheHeaders(CACHE_TTL_SEC) }
  );
}

type PrimaryOutcome =
  | { ok: true; matches: UpstreamMatch[]; empty: boolean }
  | { ok: false; status: number };

/** alquran.cloud global search. 404 means "no matches", not a failure. */
async function searchPrimary(query: string): Promise<PrimaryOutcome> {
  try {
    const response = await fetch(`${API_BASE}/search/${encodeURIComponent(query)}`, {
      next: { revalidate: 300 },
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (response.status === 404) return { ok: true, matches: [], empty: true };

    if (!response.ok) {
      log.warn('upstream search failed', { status: response.status });
      return { ok: false, status: response.status };
    }

    const data = (await response.json()) as { code?: number; status?: string; data?: { matches?: unknown } };
    if (data.code === 404) return { ok: true, matches: [], empty: true };
    if (data.code !== 200) {
      log.warn('upstream search body error', { code: data.code });
      return { ok: false, status: data.code ?? 500 };
    }

    const rawMatches = data.data?.matches;
    const matches = Array.isArray(rawMatches) ? (rawMatches as UpstreamMatch[]) : [];
    return { ok: true, matches, empty: false };
  } catch (error) {
    log.warn('upstream search request failed', { error });
    return { ok: false, status: 500 };
  }
}

/**
 * quran.com v4 fallback. alquran.cloud deterministically errors on some very
 * common queries ("الله", "محمد", ...), so a reader-visible 502 there is worth
 * one extra request. Returns null when the fallback itself fails.
 */
async function searchFallback(query: string, size: number, lang: 'en' | 'ar') {
  try {
    const url =
      `${QURAN_COM_API_BASE}/search?q=${encodeURIComponent(query)}` +
      `&size=${size}&page=1&language=en`;
    const response = await fetch(url, {
      next: { revalidate: 300 },
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) {
      log.warn('fallback search failed', { status: response.status });
      return null;
    }
    const data = await response.json();
    const search = (data as { search?: unknown })?.search;
    if (!search || typeof search !== 'object') {
      log.warn('fallback search returned an unexpected payload');
      return null;
    }
    return mapQuranComSearch(data, lang);
  } catch (error) {
    log.warn('fallback search request failed', { error });
    return null;
  }
}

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
  const cached = await getCachedJson<{ code: number; status: string; data: SearchData }>(cacheKey);
  if (cached) return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });

  try {
    const primary = await searchPrimary(query);

    if (primary.ok) {
      if (primary.empty) {
        const empty = { code: 200, status: 'OK', data: { count: 0, matches: [] } };
        await setCachedJson(cacheKey, empty, CACHE_TTL_SEC);
        return emptyResult();
      }

      const selected = selectMatches(primary.matches, lang);
      const payload = {
        code: 200,
        status: 'OK',
        data: {
          // The full filtered count, not the edition-duplicated upstream count.
          count: selected.length,
          matches: selected.slice(0, size),
        },
      };

      await setCachedJson(cacheKey, payload, CACHE_TTL_SEC);
      return NextResponse.json(payload, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
    }

    // The primary search failed (HTTP error, body error, timeout or network).
    // quran.com answers queries the primary rejects, so try it before 502ing.
    const fallback = await searchFallback(query, size, lang);
    if (fallback) {
      log.info('served search from quran.com fallback', { query, lang });
      const payload = {
        code: 200,
        status: 'OK',
        data: { count: fallback.count, matches: fallback.matches.slice(0, size) },
      };
      await setCachedJson(cacheKey, payload, CACHE_TTL_SEC);
      return NextResponse.json(payload, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
    }

    return NextResponse.json({ code: primary.status, status: 'Error' }, { status: 502 });
  } catch (error) {
    log.error('search failed', { query, error });
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 502 });
  }
}
