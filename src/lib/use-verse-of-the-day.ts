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

/** Get today's verse with text translated to the current app language */
export function useVerseOfTheDay(locale: Locale) {
  const [verse, setVerse] = useState<DailyVerse>(() => getVerseOfTheDay());
  const [loading, setLoading] = useState(true);

  const loadLocalizedText = useCallback(async () => {
    const baseVerse = getVerseOfTheDay();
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
