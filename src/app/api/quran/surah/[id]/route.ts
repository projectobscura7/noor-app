import { NextRequest, NextResponse } from 'next/server';
import { QURAN_API_BASE } from '@/lib/api-config';
import { sanitizeEdition, sanitizeTranslations } from '@/lib/quran-editions';
import { ensureEditions } from '@/lib/seed-helpers';
import { getCachedJson, setCachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import type { SurahData } from '@/lib/quran-types';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/surah/[id]');

// Large surah payloads (up to 3 API calls) need a generous function budget (D6)
export const maxDuration = 30;

/** 30-minute freshness for surah payloads (matches the original local TTL). */
const CACHE_TTL_SEC = 30 * 60;

interface SurahPayload {
  code: unknown;
  status: unknown;
  data: unknown;
  translations: { id: string; data: SurahData }[];
  translation: SurahData | null;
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
  const cached = await getCachedJson<SurahPayload>(cacheKey);
  if (cached) return NextResponse.json(cached, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });

  try {
    // Fetch Arabic text
    const arabicRes = await fetch(`${API_BASE}/surah/${surahId}/${edition}`, { next: { revalidate: 3600 } });
    if (!arabicRes.ok) {
      return NextResponse.json({ code: 404, status: 'Not Found' }, { status: 404 });
    }
    const arabicData = await arabicRes.json();

    // Fetch all translations in parallel
    const translationPromises = translationIds.map(tid =>
      fetch(`${API_BASE}/surah/${surahId}/${tid}`, { next: { revalidate: 3600 } })
        .then(res => res.ok ? res.json() : null)
        .catch(() => null)
    );
    const translationResults = await Promise.all(translationPromises);

    // Build translations array: [{ id, data: SurahData }]
    const translations: { id: string; data: SurahData }[] = [];
    for (let i = 0; i < translationIds.length; i++) {
      const result = translationResults[i];
      if (result?.data) {
        translations.push({ id: translationIds[i], data: result.data });
      }
    }

    const result = {
      code: arabicData.code,
      status: arabicData.status,
      data: arabicData.data,
      translations,
      // Backward compat: single "translation" field using first result
      translation: translations[0]?.data || null,
    };

    await setCachedJson(cacheKey, result, CACHE_TTL_SEC);
    return NextResponse.json(result, { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  } catch (error) {
    log.error('surah detail failed', { id: surahId, error });
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 500 });
  }
}