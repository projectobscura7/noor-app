import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Locale, LocaleInfo, TranslationDict, InterpolationParams } from './types';
import { detectLocale, DEFAULT_LOCALE, LOCALES } from './types';
// English is the hydration fallback and the source of missing-key fallbacks.
// The other dictionaries are split into on-demand chunks: shipping all five
// together added ~37 KB gzip to every app route for a single active locale.
import en from './locales/en';

const dictionaries: Partial<Record<Locale, TranslationDict>> = { en };
const inFlight = new Map<Locale, Promise<TranslationDict>>();

const DICTIONARY_LOADERS: Record<
  Exclude<Locale, 'en'>,
  () => Promise<{ default: TranslationDict }>
> = {
  az: () => import('./locales/az'),
  tr: () => import('./locales/tr'),
  ka: () => import('./locales/ka'),
  ru: () => import('./locales/ru'),
};

/** Load (and cache) a locale dictionary. Concurrent callers share one import. */
export async function loadDictionary(locale: Locale): Promise<TranslationDict> {
  const cached = dictionaries[locale];
  if (cached) return cached;

  const existing = inFlight.get(locale);
  if (existing) return existing;

  const loader = DICTIONARY_LOADERS[locale as Exclude<Locale, 'en'>];
  if (!loader) return en;

  const promise = loader()
    .then((module) => {
      dictionaries[locale] = module.default;
      inFlight.delete(locale);
      return module.default;
    })
    .catch((error) => {
      inFlight.delete(locale);
      throw error;
    });
  inFlight.set(locale, promise);
  return promise;
}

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

function translateWith(
  dictionary: TranslationDict,
  key: string,
  params?: InterpolationParams
): string {
  let value = getNestedValue(dictionary, key);
  if (value === undefined) {
    // Fallback to English (also the initial hydration dictionary).
    value = getNestedValue(en, key);
  }
  return typeof value === 'string' ? interpolate(value, params) : key;
}

// ─── Zustand Store ───────────────────────────────────────────────

interface I18nState {
  locale: Locale;
  /** Dictionary for `locale`; English until the requested chunk resolves. */
  dictionary: TranslationDict;
  setLocale: (locale: Locale) => void;
  setDictionary: (locale: Locale, dictionary: TranslationDict) => void;
}

export const useI18nStore = create<I18nState>()(
  persist(
    (set, get) => ({
      locale: DEFAULT_LOCALE,
      dictionary: en,
      setLocale: (locale: Locale) => {
        // Use a cached dictionary immediately; otherwise English until the
        // on-demand chunk arrives (setDictionary swaps it in).
        set({
          locale,
          dictionary: dictionaries[locale] ?? dictionaries[DEFAULT_LOCALE] ?? en,
        });
        if (!dictionaries[locale]) {
          void loadDictionary(locale)
            .then((dictionary) => get().setDictionary(locale, dictionary))
            .catch(() => {
              // Keep the English fallback if the chunk fails to load.
            });
        }
      },
      setDictionary: (locale, dictionary) => {
        // Ignore a late chunk if the user switched again while it loaded.
        if (get().locale === locale) set({ dictionary });
      },
    }),
    {
      name: 'noor-i18n-locale',
      partialize: (state) => ({ locale: state.locale }),
      // Rehydrate from stored value but validate it; also start loading the
      // dictionary for the restored locale.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const stored = state.locale;
        if (!LOCALES.some((locale) => locale.code === stored)) {
          state.setLocale(detectLocale());
        } else {
          state.setLocale(stored);
        }
      },
    }
  )
);

// ─── Translation Function ────────────────────────────────────────

/**
 * Resolve a dot-path key to a translated string.
 * Returns the key itself if not found (so missing translations are visible).
 * Falls back to English while a non-default dictionary is still loading.
 */
export function translate(locale: Locale, key: string, params?: InterpolationParams): string {
  return translateWith(
    dictionaries[locale] ?? dictionaries[DEFAULT_LOCALE] ?? en,
    key,
    params
  );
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
  const dictionary = useI18nStore((s) => s.dictionary);
  return (key: string, params?: InterpolationParams) => translateWith(dictionary, key, params);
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
  // Only set if not already persisted (first visit). Persisted locales are
  // handled by onRehydrateStorage above.
  if (!parsed?.state?.locale) {
    useI18nStore.getState().setLocale(detected);
  }
}

export { LOCALES, DEFAULT_LOCALE, type Locale, type LocaleInfo };
