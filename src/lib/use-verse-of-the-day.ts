'use client';

import { useState, useEffect, useCallback } from 'react';
import { getVerseOfTheDay, type DailyVerse } from './verse-of-the-day';
import { getAbsoluteAyahNumber } from './audio-cache';
import { QURAN_API_BASE } from './api-config';
import type { Locale } from './i18n/types';

/**
 * Locale → Quran translation edition mapping.
 * Georgian has no Quran translation on alquran.cloud — falls back to English.
 */
const LOCALE_TRANSLATION_MAP: Record<Locale, string> = {
  en: 'en.sahih',
  az: 'az.musayev',
  tr: 'tr.diyanet',
  ru: 'ru.kuliev',
  ka: 'en.sahih',
  ar: 'ar.muyassar',
};

// Cache translated verse text: key = edition:surah:ayah
const verseCache = new Map<string, string>();

// Cache the server-selected verse per day (source of truth = DB pool, C4)
const dailyVerseCache = new Map<string, DailyVerse>();

function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/**
 * Fetch today's verse from `/api/verse-of-the-day` (DB-backed pool).
 * Throws on network/parse failure so the caller can use the static pool.
 */
async function fetchServerVerse(): Promise<DailyVerse> {
  const key = dayKey();
  const cached = dailyVerseCache.get(key);
  if (cached) return cached;

  const res = await fetch('/api/verse-of-the-day', { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const verse = data?.verse as DailyVerse | undefined;
  if (!verse || typeof verse.surah !== 'number' || typeof verse.ayah !== 'number') {
    throw new Error('Malformed verse payload');
  }
  dailyVerseCache.set(key, verse);
  return verse;
}

/** Get today's verse with text translated to the current app language */
export function useVerseOfTheDay(locale: Locale) {
  const [verse, setVerse] = useState<DailyVerse>(() => getVerseOfTheDay());
  const [loading, setLoading] = useState(true);

  const loadLocalizedText = useCallback(async () => {
    // Prefer the server-selected verse (DB pool); fall back to the static pool
    let baseVerse: DailyVerse;
    try {
      baseVerse = await fetchServerVerse();
    } catch {
      baseVerse = getVerseOfTheDay();
    }
    const edition = LOCALE_TRANSLATION_MAP[locale] || 'en.sahih';
    const cacheKey = `${edition}:${baseVerse.surah}:${baseVerse.ayah}`;

    // English is already hardcoded — skip network for en
    if (edition === 'en.sahih') {
      setVerse(baseVerse);
      setLoading(false);
      return;
    }

    // Check cache
    const cached = verseCache.get(cacheKey);
    if (cached) {
      setVerse({ ...baseVerse, text: cached });
      setLoading(false);
      return;
    }

    // Fetch translation for this specific ayah
    const globalAyah = getAbsoluteAyahNumber(baseVerse.surah, baseVerse.ayah);
    try {
      const res = await fetch(`${QURAN_API_BASE}/ayah/${globalAyah}/${edition}`, {
        headers: { 'Accept': 'application/json' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const translatedText = data?.data?.text as string | undefined;
      if (translatedText) {
        verseCache.set(cacheKey, translatedText);
        setVerse({ ...baseVerse, text: translatedText });
      } else {
        setVerse(baseVerse);
      }
    } catch {
      // Network failure — fall back to English hardcoded text
      setVerse(baseVerse);
    } finally {
      setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    setLoading(true);
    loadLocalizedText();
  }, [loadLocalizedText]);

  return { verse, loading };
}
