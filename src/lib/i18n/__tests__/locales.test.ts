import { describe, expect, it } from 'vitest';
import en from '../locales/en';
import az from '../locales/az';
import tr from '../locales/tr';
import ka from '../locales/ka';
import ru from '../locales/ru';
import type { TranslationDict } from '../types';

function collect(obj: TranslationDict, prefix = ''): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') out.push(path);
    else if (value && typeof value === 'object') out.push(...collect(value, path));
  }
  return out;
}

describe('in-app locale catalogues', () => {
  const enKeys = collect(en);

  it('every locale provides the same leaf keys as English', () => {
    const enSet = new Set(enKeys);
    for (const [name, dict] of Object.entries({ az, tr, ka, ru })) {
      const keys = new Set(collect(dict as TranslationDict));
      const missing = enKeys.filter((key) => !keys.has(key));
      const extra = [...keys].filter((key) => !enSet.has(key));
      expect({ locale: name, missing, extra }).toEqual({ locale: name, missing: [], extra: [] });
    }
  });

  it('does not use an object namespace as a leaf translation', () => {
    // Regression: t('quran.collections') resolved to an object, so translate()
    // returned the raw key. The dialog now uses quran.collections.title.
    const dict = en as unknown as Record<string, Record<string, unknown>>;
    expect(typeof dict.quran.collections).toBe('object');
    expect((dict.quran.collections as Record<string, string>).title).toBe('Collections');
  });

  it('includes every key used by the Quran settings panel', () => {
    const dict = en as unknown as Record<string, Record<string, unknown>>;
    expect(dict.quran.downloadCenter).toBeTruthy();
    expect(dict.quran.downloadCenterDesc).toBeTruthy();
  });
});
