import { describe, expect, it } from 'vitest';
import { buildManifest, localeFromAcceptLanguage } from '@/lib/manifest';

describe('PWA manifest', () => {
  it('selects the first supported Accept-Language tag', () => {
    expect(localeFromAcceptLanguage('ru-RU,ru;q=0.9,en;q=0.5')).toBe('ru');
    expect(localeFromAcceptLanguage('ar-AE,ar;q=0.9')).toBe('ar');
    expect(localeFromAcceptLanguage('de-DE,en;q=0.8')).toBe('en');
    expect(localeFromAcceptLanguage(null)).toBe('en');
  });

  it('leaves rotation and desktop window chrome to the OS', () => {
    for (const locale of ['en', 'ru', 'ar']) {
      const manifest = buildManifest(locale);
      expect(manifest.display).toBe('standalone');
      expect('orientation' in manifest).toBe(false);
      expect('display_override' in manifest).toBe(false);
    }
  });

  it('launches the localized app in the right direction', () => {
    const ar = buildManifest('ar');
    expect(ar.lang).toBe('ar');
    expect(ar.dir).toBe('rtl');
    expect(ar.start_url).toBe('/ar/prayer-times?utm_source=pwa');
    expect(String(ar.name)).toContain('نور');

    const ru = buildManifest('ru');
    expect(ru.lang).toBe('ru');
    expect(ru.start_url).toBe('/ru/prayer-times?utm_source=pwa');

    // Unknown locales fall back to English rather than emitting a broken URL.
    expect(buildManifest('xx').start_url).toBe('/en/prayer-times?utm_source=pwa');
  });
});
