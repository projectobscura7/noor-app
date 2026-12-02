'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { rehydrateLocale, useI18nStore, LOCALES } from '@/lib/i18n';

/**
 * Syncs the HTML element's `dir` and `lang` attributes with the active
 * locale. Priority:
 *   1. URL locale on localized website routes (/en, /ru, /ar) — so Arabic
 *      website pages render RTL regardless of the in-app language choice.
 *   2. The in-app language store (Noor shell) on non-localized routes.
 * (App-level language handling will be revisited in the app update pass.)
 */
const URL_LOCALES = ['en', 'ru', 'ar'] as const;

/**
 * The app-shell LOCALES list no longer includes Arabic (the app UI ships
 * az/tr/ka/en/ru), but the WEBSITE still has /ar pages, which must render
 * RTL. Resolve the direction for URL locales independently of the app list.
 */
const RTL_LOCALES = new Set(['ar', 'fa', 'he', 'ur']);

function urlLocale(pathname: string): string | null {
  const seg = pathname.split('/')[1] || '';
  return (URL_LOCALES as readonly string[]).includes(seg) ? seg : null;
}

export function HtmlDirSync() {
  const locale = useI18nStore((s) => s.locale);
  const pathname = usePathname();

  // Restore the persisted in-app locale only after hydration: the server
  // always renders the English fallback, so reading storage earlier would
  // produce a mismatch and a visible language flash.
  useEffect(() => {
    void rehydrateLocale();
  }, []);

  useEffect(() => {
    const code = urlLocale(pathname) ?? locale;
    const info = LOCALES.find((l) => l.code === code);
    const dir = info?.dir ?? (RTL_LOCALES.has(code) ? 'rtl' : 'ltr');
    document.documentElement.lang = code;
    document.documentElement.dir = dir;
  }, [locale, pathname]);

  return null;
}
