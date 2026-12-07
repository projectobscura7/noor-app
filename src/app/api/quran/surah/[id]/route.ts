import { NextRequest, NextResponse } from 'next/server';
import { QURAN_API_BASE } from '@/lib/api-config';
import { sanitizeEdition, sanitizeTranslations } from '@/lib/quran-editions';
import { ensureEditions } from '@/lib/seed-helpers';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders, NO_STORE } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import type { SurahData } from '@/lib/quran-types';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/surah/[id]');

// Large surah payloads (up to 3 API calls) need a generous function budget (D6)
export const maxDuration = 30;

/** 30-minute freshness for surah payloads (matches the original local TTL). */
const CACHE_TTL_SEC = 30 * 60;
const UPSTREAM_TIMEOUT_MS = 8_000;

interface SurahPayload {
  code: unknown;
  status: unknown;
  data: unknown;
  translations: { id: string; data: SurahData }[];
  translation: SurahData | null;
}

function isUsableSurah(value: unknown, surahId: number): value is SurahData {
  if (!value || typeof value !== 'object') return false;
  const row = value as { number?: unknown; ayahs?: unknown };
  return (
    row.number === surahId &&
    Array.isArray(row.ayahs) &&
    row.ayahs.length > 0
  );
}

/**
 * A cached entry is only usable when the Arabic body and every requested
 * translation are present. Older deployments cached empty/partial payloads;
 * those are ignored and refetched instead of being served.
 */
function isCompletePayload(
  value: unknown,
  surahId: number,
  translationIds: string[]
): value is SurahPayload {
  if (!value || typeof value !== 'object') return false;
  const payload = value as SurahPayload;
  if (!isUsableSurah(payload.data, surahId)) return false;
  if (!Array.isArray(payload.translations)) return false;
  const byId = new Map<string, unknown>();
  for (const translation of payload.translations) {
    if (translation && typeof translation.id === 'string') {
      byId.set(translation.id, translation.data);
    }
  }
  return translationIds.every((id) => isUsableSurah(byId.get(id), surahId));
}

function notFound() {
  return NextResponse.json(
    { code: 404, status: 'Not Found', data: null },
    { status: 404 }
  );
}

function upstreamError() {
  return NextResponse.json(
    { code: 502, status: 'Bad Gateway', data: null },
    { status: 502 }
  );
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // The id feeds both the upstream URL and the cache key — reject anything
  // outside the 114 canonical surahs before either is built.
  const surahId = Number(id);
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
    return NextResponse.json(
      { code: 400, status: 'Bad Request', data: null },
      { status: 400 }
    );
  }
  const { searchParams } = new URL(request.url);
  // Phase C3: load the DB edition catalog (static + admin-added) into the
  // in-process allowlist before sanitizing — no deploy needed for new editions
  await ensureEditions();
  // Sanitize against allowlists to prevent arbitrary cache-key growth
  const edition = sanitizeEdition(searchParams.get('edition'), 'quran-uthmani');
  const translationIds = sanitizeTranslations(searchParams.get('translations'), 'en.sahih');
  const translationsParam = translationIds.join(',');

  const cacheKey = `surah-detail:${surahId}:${edition}:${translationsParam}`;
  // D2: L1 (process) → L2 (Redis, shared across instances) read-through cache
  const cached = await getCachedJson<unknown>(cacheKey);
  if (isCompletePayload(cached, surahId, translationIds)) {
    return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  }

  // no-store and an 8s timeout per attempt: a 200-with-error body must never
  // be pinned in Next's fetch cache (same rationale as the generic proxy).
  const signal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  ]);

  try {
    const arabicRes = await fetch(`${API_BASE}/surah/${surahId}/${edition}`, {
      cache: 'no-store',
      signal,
    });
    if (!arabicRes.ok) {
      if (arabicRes.status === 404) return notFound();
      log.warn('arabic upstream failed', { id: surahId, status: arabicRes.status });
      return upstreamError();
    }
    const arabicBody = (await arabicRes.json()) as {
      code?: unknown;
      status?: unknown;
      data?: unknown;
    };
    if (arabicBody?.code !== 200 || !isUsableSurah(arabicBody.data, surahId)) {
      if (arabicBody?.code === 404) return notFound();
      log.warn('invalid arabic payload', { id: surahId, code: arabicBody?.code });
      return upstreamError();
    }

    // Fetch all translations in parallel; each failure is dropped and the
    // partial result is returned uncached rather than poisoning the cache.
    const translationPromises = translationIds.map(async (tid) => {
      try {
        const res = await fetch(`${API_BASE}/surah/${surahId}/${tid}`, {
          cache: 'no-store',
          signal,
        });
        if (!res.ok) return null;
        const body = (await res.json()) as { code?: unknown; data?: unknown };
        if (body?.code !== 200 || !isUsableSurah(body.data, surahId)) return null;
        return { id: tid, data: body.data as SurahData };
      } catch (error) {
        if (request.signal.aborted) throw error;
        return null;
      }
    });
    const translationResults = await Promise.all(translationPromises);

    const translations = translationResults.filter(
      (translation): translation is { id: string; data: SurahData } =>
        translation !== null
    );

    const result = {
      code: 200,
      status: 'OK',
      data: arabicBody.data,
      translations,
      // Backward compat: single "translation" field using first result
      translation: translations[0]?.data ?? null,
    };

    if (translations.length === translationIds.length) {
      await setCachedJson(cacheKey, result, CACHE_TTL_SEC);
      return NextResponse.json(result, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
    }

    log.warn('partial translation payload, not cached', {
      id: surahId,
      requested: translationIds,
      received: translations.map((translation) => translation.id),
    });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    if (request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    const name =
      error && typeof error === 'object' && 'name' in error
        ? (error as { name?: unknown }).name
        : null;
    if (name === 'TimeoutError' || name === 'AbortError') {
      log.warn('surah detail timed out', { id: surahId });
      return upstreamError();
    }
    log.error('surah detail failed', { id: surahId, error });
    return NextResponse.json({ code: 500, status: 'Error', data: null }, { status: 500 });
  }
}
