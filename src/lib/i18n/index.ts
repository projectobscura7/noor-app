import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, LocaleInfo, TranslationDict, InterpolationParams } from './types';
import { detectLocale, DEFAULT_LOCALE, LOCALES } from './types';
import en from './locales/en';
import az from './locales/az';
import tr from './locales/tr';
import ka from './locales/ka';
import ru from './locales/ru';
import ar from './locales/ar';

const TRANSLATIONS: Record<Locale, TranslationDict> = { en, az, tr, ka, ru, ar };

// Extensibility: add new locales by creating a file in locales/,
// adding to the Locale type in types.ts, the LOCALES array, and this map.

function getNestedValue(obj: TranslationDict, path: string): string | TranslationDict | undefined {
  const keys = path.split('.');
  let current: unknown = obj;
  for (const key of keys) {
    if (current === null || current === undefined || typeof current !== 'object') return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current as string | TranslationDict | undefined;
}

function interpolate(template: string, params?: InterpolationParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = params[key];
    return value !== undefined ? String(value) : `{{${key}}}`;
  });
}

// ─── Zustand Store ───────────────────────────────────────────────

interface I18nState {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set) => ({
      locale: DEFAULT_LOCALE,
      setLocale: (locale: Locale) => set({ locale }),
    }),
    {
      name: 'noor-i18n-locale',
      partialize: (state) => ({ locale: state.locale }),
      // Rehydrate from stored value but validate it
      onRehydrateStorage: () => (state) => {
        if (state) {
          const stored = state.locale;
          if (!LOCALES.some(l => l.code === stored)) {
            state.locale = detectLocale();
          }
        }
      },
    }
  )
);

// ─── Translation Function ────────────────────────────────────────

/**
 * Resolve a dot-path key to a translated string.
 * Returns the key itself if not found (so missing translations are visible).
 */
export function translate(locale: Locale, key: string, params?: InterpolationParams): string {
  const dict = TRANSLATIONS[locale] ?? TRANSLATIONS[DEFAULT_LOCALE];
  const fallback = TRANSLATIONS[DEFAULT_LOCALE];

  let value = getNestedValue(dict, key);
  if (value === undefined) {
    // Fallback to English
    value = getNestedValue(fallback, key);
  }

  if (typeof value === 'string') {
    return interpolate(value, params);
  }

  // If the resolved value is an object (wrong key depth), return the key
  return key;
}

// ─── React Hook ───────────────────────────────────────────────────

/**
 * useT() — returns a `t()` function bound to the current locale.
 *
 * Usage:
 *   const t = useT();
 *   <h1>{t('nav.home')}</h1>
 *   <p>{t('home.prayed', { count: 3 })}</p>
 */
export function useT() {
  const locale = useI18nStore((s) => s.locale);
  return (key: string, params?: InterpolationParams) => translate(locale, key, params);
}

/** Get current locale code */
export function useLocale() {
  return useI18nStore((s) => s.locale);
}

/** Get locale info (name, flag, etc.) */
export function useLocaleInfo() {
  const locale = useI18nStore((s) => s.locale);
  return LOCALES.find(l => l.code === locale) ?? LOCALES[0];
}

// Initialize locale from browser on first load (client-side only)
if (typeof window !== 'undefined') {
  const stored = localStorage.getItem('noor-i18n-locale');
  const parsed = stored ? JSON.parse(stored) : null;
  const initial = parsed?.state?.locale || null;
  const detected = detectLocale(initial);
  // Only set if not already persisted (first visit)
  if (!parsed?.state?.locale) {
    useI18nStore.getState().setLocale(detected);
  }
}

export { LOCALES, DEFAULT_LOCALE, type Locale, type LocaleInfo };