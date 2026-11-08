// App-shell languages. These are deliberately different from the website
// locales (en/ru/ar): the Noor app serves Azerbaijani, Turkish and Georgian
// users, so the in-app interface supports az/tr/ka/en/ru.
export type Locale = 'en' | 'az' | 'tr' | 'ka' | 'ru';

export interface LocaleInfo {
  code: Locale;
  name: string;
  nativeName: string;
  flag: string;
  dir: 'ltr' | 'rtl';
}

export const LOCALES: LocaleInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧', dir: 'ltr' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', flag: '🇦🇿', dir: 'ltr' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷', dir: 'ltr' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', flag: '🇬🇪', dir: 'ltr' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺', dir: 'ltr' },
];

export const DEFAULT_LOCALE: Locale = 'en';

/** Resolve locale from browser or stored preference */
export function detectLocale(stored?: string | null): Locale {
  if (stored && LOCALES.some(l => l.code === stored)) return stored as Locale;

  // Try browser language
  const lang = navigator?.language?.split('-')[0] || '';
  if (LOCALES.some(l => l.code === lang)) return lang as Locale;

  return DEFAULT_LOCALE;
}

/** Flat nested object type for translations */
export type TranslationDict = {
  [key: string]: string | TranslationDict;
};

/** Interpolation params: {{key}} in strings */
export type InterpolationParams = Record<string, string | number>;