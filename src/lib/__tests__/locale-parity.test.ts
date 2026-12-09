/**
 * Locale key parity — every translated catalogue must expose exactly the
 * English key set. Missing keys render as raw key paths (the bug this catches:
 * `common.subscribe` on RU/AR blog pages before it was fixed).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import enApp from '@/lib/i18n/locales/en';
import azApp from '@/lib/i18n/locales/az';
import trApp from '@/lib/i18n/locales/tr';
import kaApp from '@/lib/i18n/locales/ka';
import ruApp from '@/lib/i18n/locales/ru';

type Catalog = { [key: string]: string | Catalog };

function flatten(catalog: Catalog, prefix = ''): string[] {
  return Object.entries(catalog).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === 'string' ? [path] : flatten(value, path);
  });
}

function loadWebsiteMessages(locale: string): Catalog {
  const path = join(process.cwd(), 'src', 'messages', `${locale}.json`);
  return JSON.parse(readFileSync(path, 'utf8')) as Catalog;
}

function missingKeys(reference: Catalog, candidate: Catalog): string[] {
  const referenceKeys = new Set(flatten(reference));
  return flatten(candidate).filter((key) => !referenceKeys.has(key));
}

describe('website message catalogs', () => {
  const english = loadWebsiteMessages('en');
  const englishKeys = flatten(english).sort();

  for (const locale of ['ru', 'ar']) {
    it(`${locale} exposes exactly the English key set`, () => {
      const keys = flatten(loadWebsiteMessages(locale)).sort();
      expect(keys.filter((key) => !englishKeys.includes(key))).toEqual([]);
      expect(englishKeys.filter((key) => !keys.includes(key))).toEqual([]);
    });
  }
});

describe('app-shell dictionaries', () => {
  const dictionaries: Record<string, Catalog> = {
    az: azApp as Catalog,
    tr: trApp as Catalog,
    ka: kaApp as Catalog,
    ru: ruApp as Catalog,
  };

  for (const [locale, dictionary] of Object.entries(dictionaries)) {
    it(`${locale} exposes exactly the English key set`, () => {
      expect(missingKeys(dictionary, enApp as Catalog)).toEqual([]);
      expect(missingKeys(enApp as Catalog, dictionary)).toEqual([]);
    });
  }
});
