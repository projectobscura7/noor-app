'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useI18nStore, LOCALES } from '@/lib/i18n';

/**
 * Syncs the HTML element's `dir` and `lang` attributes with the active
 * locale. Priority:
 *   1. URL locale on localized website routes (/en, /ru, /ar) — so Arabic
 *      website pages render RTL regardless of the in-app language choice.
 *   2. The in-app language store (Noor shell) on non-localized routes.
 * (App-level language handling will be revisited in the app update pass.)
 */
const URL_LOCALES = ['en', 'ru', 'ar'] as const;

function urlLocale(pathname: string): string | null {
  const seg = pathname.split('/')[1] || '';
  return (URL_LOCALES as readonly string[]).includes(seg) ? seg : null;
}

export function HtmlDirSync() {
  const locale = useI18nStore((s) => s.locale);
  const pathname = usePathname();

  useEffect(() => {
    const code = urlLocale(pathname) ?? locale;
    const info = LOCALES.find((l) => l.code === code);
    document.documentElement.lang = code;
    document.documentElement.dir = info?.dir || 'ltr';
  }, [locale, pathname]);

  return null;
}
