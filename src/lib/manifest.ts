import { routing } from '@/i18n/routing';

type ManifestLocale = (typeof routing.locales)[number];

const COPY: Record<
  ManifestLocale,
  {
    name: string;
    shortName: string;
    description: string;
    shortcuts: { prayer: string; quran: string; dhikr: string; zakat: string };
  }
> = {
  en: {
    name: 'Noor - Islamic Companion',
    shortName: 'Noor',
    description:
      'Prayer times, Quran, Dhikr counter, Qibla compass, and Islamic ebook library',
    shortcuts: { prayer: 'Prayer Times', quran: 'Quran', dhikr: 'Dhikr', zakat: 'Zakat Calculator' },
  },
  ru: {
    name: 'Noor — Исламский спутник',
    shortName: 'Noor',
    description:
      'Время намаза, Коран, зикр, кибла и исламская электронная библиотека',
    shortcuts: { prayer: 'Время намаза', quran: 'Коран', dhikr: 'Зикр', zakat: 'Калькулятор закята' },
  },
  ar: {
    name: 'نور — رفيقك الإسلامي',
    shortName: 'نور',
    description: 'أوقات الصلاة، القرآن، الأذكار، القبلة، ومكتبة إسلامية',
    shortcuts: { prayer: 'أوقات الصلاة', quran: 'القرآن', dhikr: 'الذكر', zakat: 'حاسبة الزكاة' },
  },
};

function isLocale(value: string): value is ManifestLocale {
  return (routing.locales as readonly string[]).includes(value);
}

/** First supported language from an Accept-Language header (defaults to en). */
export function localeFromAcceptLanguage(header: string | null): ManifestLocale {
  if (!header) return routing.defaultLocale;
  for (const entry of header.split(',')) {
    const tag = entry.split(';')[0]?.trim().toLowerCase();
    const primary = tag?.split('-')[0];
    if (primary && isLocale(primary)) return primary;
  }
  return routing.defaultLocale;
}

/** Locale-aware PWA manifest so RU/AR installs do not launch the English app. */
export function buildManifest(locale: string): Record<string, unknown> {
  const l: ManifestLocale = isLocale(locale) ? locale : routing.defaultLocale;
  const copy = COPY[l];
  const url = (path: string) => `/${l}${path}?utm_source=pwa`;

  return {
    name: copy.name,
    short_name: copy.shortName,
    description: copy.description,
    id: '/',
    scope: '/',
    start_url: url('/prayer-times'),
    display: 'standalone',
    // No display_override: window-controls-overlay hides the native Windows
    // title bar and leaves no drag region unless the app implements one.
    // No orientation: omitting it lets the installed app follow the device's
    // system rotation setting instead of being locked to portrait.
    background_color: '#0c0a09',
    theme_color: '#059669',
    launch_handler: { client_mode: 'focus-existing' },
    lang: l,
    dir: l === 'ar' ? 'rtl' : 'ltr',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-192-maskable.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-512-maskable.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: copy.shortcuts.prayer,
        url: url('/prayer-times'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: copy.shortcuts.quran,
        url: url('/quran'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: copy.shortcuts.dhikr,
        url: url('/dhikr'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: copy.shortcuts.zakat,
        url: url('/zakat'),
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
    categories: ['lifestyle', 'education', 'books'],
  };
}
