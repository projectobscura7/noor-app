import { NextRequest, NextResponse } from 'next/server';

export const maxDuration = 30; // Allow up to 30s for large surahs

import { QURAN_API_BASE } from '@/lib/api-config';
import { sanitizeEdition, sanitizeTranslations } from '@/lib/quran-editions';
import { ensureEditions } from '@/lib/seed-helpers';
import type { SurahData } from '@/lib/quran-types';
const API_BASE = QURAN_API_BASE;

const CACHE = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30;
const CACHE_MAX = 200;

function getCached(key: string) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    // Refresh LRU position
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
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  // Phase C3: load the DB edition catalog (static + admin-added) into the
  // in-process allowlist before sanitizing — no deploy needed for new editions
  await ensureEditions();
  // Sanitize against allowlists to prevent arbitrary cache-key growth
  const edition = sanitizeEdition(searchParams.get('edition'), 'quran-uthmani');
  const translationIds = sanitizeTranslations(searchParams.get('translations'), 'en.sahih');
  const translationsParam = translationIds.join(',');

  const cacheKey = `surah-detail:${id}:${edition}:${translationsParam}`;
  const cached = getCached(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    // Fetch Arabic text
    const arabicRes = await fetch(`${API_BASE}/surah/${id}/${edition}`, { next: { revalidate: 3600 } });
    if (!arabicRes.ok) {
      return NextResponse.json({ code: 404, status: 'Not Found' }, { status: 404 });
    }
    const arabicData = await arabicRes.json();

    // Fetch all translations in parallel
    const translationPromises = translationIds.map(tid =>
      fetch(`${API_BASE}/surah/${id}/${tid}`, { next: { revalidate: 3600 } })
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

    setCache(cacheKey, result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Surah detail error:', error);
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 500 });
  }
}