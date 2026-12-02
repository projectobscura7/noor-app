/**
 * Security sanitizer tests (Phase D5).
 *
 * These cover the two guard rails added in Phase A/C that must never regress:
 *   - edition/translation allowlists (proxy cache-key + upstream path safety)
 *   - the SSRF allowlist for externally hosted ebook files
 */
import { describe, it, expect, afterEach } from 'vitest';
import {
  isValidArabicEdition,
  isValidTranslationEdition,
  sanitizeEdition,
  sanitizeTranslations,
  registerEdition,
  unregisterEdition,
  clearRegisteredEditions,
  getRegisteredEditions,
} from '@/lib/quran-editions';
import { isAllowedEbookUrl } from '@/lib/url-allowlist';

afterEach(() => {
  clearRegisteredEditions();
  delete process.env.BLOB_READ_WRITE_TOKEN;
});

describe('quran edition allowlist', () => {
  it('accepts known arabic + translation editions', () => {
    expect(isValidArabicEdition('quran-uthmani')).toBe(true);
    expect(isValidTranslationEdition('en.sahih')).toBe(true);
    expect(sanitizeEdition('en.yusufali', 'en.sahih')).toBe('en.yusufali');
  });

  it('rejects unknown editions and falls back', () => {
    expect(sanitizeEdition('evil/../../etc/passwd', 'quran-uthmani')).toBe('quran-uthmani');
    expect(sanitizeEdition('', 'en.sahih')).toBe('en.sahih');
    expect(sanitizeEdition(null, 'en.sahih')).toBe('en.sahih');
    expect(isValidTranslationEdition('not-an-edition')).toBe(false);
  });

  it('drops invalid ids from a translation list but keeps valid ones', () => {
    expect(sanitizeTranslations('en.sahih,hack,az.musayev')).toEqual(['en.sahih', 'az.musayev']);
    expect(sanitizeTranslations('hack,evil')).toEqual(['en.sahih']);
    expect(sanitizeTranslations(null)).toEqual(['en.sahih']);
    expect(sanitizeTranslations(null, 'az.musayev')).toEqual(['az.musayev']);
  });

  it('dedupes and caps a translation list at five ids', () => {
    expect(sanitizeTranslations('en.sahih,en.sahih,az.musayev')).toEqual([
      'en.sahih',
      'az.musayev',
    ]);

    const ids = Array.from({ length: 8 }, (_, i) => `xx.cap-${i}`);
    for (const id of ids) {
      expect(registerEdition({ id, kind: 'translation' })).toBe(true);
    }
    expect(sanitizeTranslations(ids.join(','))).toEqual(ids.slice(0, 5));
  });

  it('registers DB-backed editions at runtime and validates their ids', () => {
    expect(registerEdition({ id: 'xx.custom-translation', kind: 'translation' })).toBe(true);
    expect(isValidTranslationEdition('xx.custom-translation')).toBe(true);
    expect(sanitizeTranslations('xx.custom-translation')).toEqual(['xx.custom-translation']);

    // A tafsir id must never be accepted as a translation
    expect(registerEdition({ id: 'xx.custom-tafsir', kind: 'tafsir' })).toBe(true);
    expect(isValidTranslationEdition('xx.custom-tafsir')).toBe(false);

    // Arabic-script variants are accepted by the arabic sanitizer only
    expect(registerEdition({ id: 'xx.arabic-variant', kind: 'arabic' })).toBe(true);
    expect(isValidArabicEdition('xx.arabic-variant')).toBe(true);

    expect(getRegisteredEditions().map((e) => e.id).sort()).toEqual([
      'xx.arabic-variant',
      'xx.custom-tafsir',
      'xx.custom-translation',
    ]);

    expect(unregisterEdition('xx.custom-translation')).toBe(true);
    expect(isValidTranslationEdition('xx.custom-translation')).toBe(false);
    expect(unregisterEdition('xx.custom-translation')).toBe(false);
  });

  it('never lets a malformed id poison the allowlist', () => {
    const bad = ['', 'x', '../escape', 'a b', 'id/with/slash', 'a'.repeat(65), '-leading-dash'];
    for (const id of bad) {
      expect(registerEdition({ id, kind: 'translation' })).toBe(false);
      expect(isValidTranslationEdition(id)).toBe(false);
    }
  });
});

describe('ebook SSRF allowlist', () => {
  it('allows only https URLs on allowlisted domains', () => {
    expect(isAllowedEbookUrl('https://archive.org/download/a/b.pdf')).toBe(true);
    expect(isAllowedEbookUrl('https://ia801504.us.archive.org/12/items/x/y.pdf')).toBe(true);
    expect(isAllowedEbookUrl('https://www.emanlibrary.com/books/a.pdf')).toBe(true);
  });

  it('blocks http, lookalike domains, and internal targets', () => {
    expect(isAllowedEbookUrl('http://archive.org/a.pdf')).toBe(false);
    expect(isAllowedEbookUrl('https://archive.org.evil.com/a.pdf')).toBe(false);
    expect(isAllowedEbookUrl('https://notarchive.org/a.pdf')).toBe(false);
    expect(isAllowedEbookUrl('https://localhost/a.pdf')).toBe(false);
    expect(isAllowedEbookUrl('https://169.254.169.254/latest/meta-data/')).toBe(false);
    expect(isAllowedEbookUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedEbookUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedEbookUrl('not a url')).toBe(false);
  });

  it('trusts Vercel Blob only while a blob token is configured', () => {
    const blobUrl = 'https://abc123.public.blob.vercel-storage.com/books/a.pdf';
    expect(isAllowedEbookUrl(blobUrl)).toBe(false);

    process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_test';
    expect(isAllowedEbookUrl(blobUrl)).toBe(true);
    // Still blocks everything else
    expect(isAllowedEbookUrl('https://evil.com/a.pdf')).toBe(false);
  });
});
