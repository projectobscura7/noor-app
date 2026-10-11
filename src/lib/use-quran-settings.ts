'use client';

import { useRef, useCallback } from 'react';
import { useQuranStore } from '@/stores/useQuranStore';
import type { AppSettings } from '@/lib/quran-types';

/**
 * Bridge hook that extracts Quran-related settings from Noor's Zustand
 * store (useQuranStore). Provides the same API shape that Quran components
 * expect (settings object + updateSettings function).
 *
 * Also exposes getQuranSettings() — a stable ref-based getter for use
 * inside event callbacks where stale closures would otherwise read
 * outdated values (needed by AudioPlayer).
 */

export interface QuranSettings {
  arabicFontSize: number;
  translationFontSize: number;
  readingMode: 'mushaf' | 'translation' | 'both' | 'classic';
  showTranslations: boolean;
  showWordByWord: boolean;
  showTajweed: boolean;
  autoScroll: boolean;
  selectedTranslations: string[];
  selectedReciter: string;
  repeatMode: 'off' | 'each' | 'range';
  repeatCount: number;
}

export function useQuranSettings() {
  const { settings, updateSettings } = useQuranStore();
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const quranSettings: QuranSettings = {
    arabicFontSize: settings.arabicFontSize,
    translationFontSize: settings.translationFontSize,
    readingMode: settings.readingMode,
    showTranslations: settings.showTranslations,
    showWordByWord: settings.showWordByWord,
    showTajweed: settings.showTajweed,
    autoScroll: settings.autoScroll,
    selectedTranslations: settings.selectedTranslations,
    selectedReciter: settings.selectedReciter,
    repeatMode: settings.repeatMode,
    repeatCount: settings.repeatCount,
  };

  const updateQuranSettings = useCallback(
    (partial: Partial<QuranSettings>) => {
      updateSettings(partial as Partial<AppSettings>);
    },
    [updateSettings]
  );

  // For AudioPlayer event callbacks that need getState()-style access
  const getQuranSettings = useCallback(() => {
    const s = settingsRef.current;
    return {
      repeatMode: s.repeatMode,
      repeatCount: s.repeatCount,
      selectedReciter: s.selectedReciter,
      autoScroll: s.autoScroll,
    } as Pick<QuranSettings, 'repeatMode' | 'repeatCount' | 'selectedReciter' | 'autoScroll'>;
  }, []);

  return { quranSettings, updateQuranSettings, getQuranSettings };
}
