'use client';

import { useEffect } from 'react';
import { useI18nStore, LOCALES } from '@/lib/i18n';

/**
 * Syncs the HTML element's `dir` and `lang` attributes
 * with the currently selected locale. Handles RTL languages like Arabic.
 */
export function HtmlDirSync() {
  const locale = useI18nStore((s) => s.locale);

  useEffect(() => {
    const info = LOCALES.find(l => l.code === locale);
    document.documentElement.lang = locale;
    document.documentElement.dir = info?.dir || 'ltr';
  }, [locale]);

  return null;
}
