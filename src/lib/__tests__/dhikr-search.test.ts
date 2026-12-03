import { describe, expect, it } from 'vitest';
import { buildDhikrSearchText, normalizeDhikrSearch } from '@/lib/dhikr-search';

describe('normalizeDhikrSearch', () => {
  it('strips Arabic diacritics and normalizes alef/ya forms', () => {
    expect(normalizeDhikrSearch('سُبْحَانَ اللَّهِ')).toBe('سبحان الله');
    expect(normalizeDhikrSearch('أَحْمَد')).toBe('احمد');
    expect(normalizeDhikrSearch('إلى')).toBe('الي');
    expect(normalizeDhikrSearch('  SubhanAllah  123  ')).toBe('subhanallah 123');
  });

  it('builds a haystack from all searchable fields', () => {
    expect(
      buildDhikrSearchText({
        title: 'Test',
        description: 'Description',
        arabic: 'سُبْحَانَ اللَّهِ',
        transliteration: 'SubhanAllah',
        translation: 'Glory',
        source: 'Muslim',
        body: 'Body',
      })
    ).toBe('test description سبحان الله subhanallah glory muslim body');
  });
});
