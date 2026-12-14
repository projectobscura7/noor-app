import { describe, expect, it } from 'vitest';
import {
  normalizeArabic,
  normalizeLatin,
  searchSurahs,
  splitHighlight,
  toAsciiDigits,
  scoreSurahMatch,
} from '@/lib/quran-search';
import { getSurahByNumber } from '@/data/surahs';

function numbers(query: string) {
  return searchSurahs(query).map((s) => s.number);
}

function joined(text: string, query: string) {
  return splitHighlight(text, query)
    .map((segment) => segment.text)
    .join('');
}

describe('normalizeArabic', () => {
  it('drops harakat and tatweel', () => {
    expect(normalizeArabic('ٱلرَّحْمَٰنِ')).toBe('الرحمن');
    expect(normalizeArabic('الرحمـــن')).toBe('الرحمن');
  });

  it('unifies alef, ya, ta marbuta and hamza seats', () => {
    expect(normalizeArabic('أَنْعَام')).toBe('انعام');
    expect(normalizeArabic('إسراء')).toBe('اسرا');
    expect(normalizeArabic('آل')).toBe('ال');
    expect(normalizeArabic('موسى')).toBe('موسي');
    expect(normalizeArabic('الفاتحة')).toBe('الفاتحه');
    expect(normalizeArabic('مؤمنون')).toBe('مومنون');
    expect(normalizeArabic('شيء')).toBe('شي');
  });

  it('collapses whitespace', () => {
    expect(normalizeArabic('  آل   عمران ')).toBe('ال عمران');
  });
});

describe('normalizeLatin', () => {
  it('lowercases and strips punctuation and diacritics', () => {
    expect(normalizeLatin('Al-Fatihah')).toBe('alfatihah');
    expect(normalizeLatin('Al-Ma’idah')).toBe('almaidah');
    expect(normalizeLatin("An-Nisa'")).toBe('annisa');
    expect(normalizeLatin('Ṣād')).toBe('sad');
  });
});

describe('toAsciiDigits', () => {
  it('converts both Arabic digit ranges', () => {
    expect(toAsciiDigits('٢')).toBe('2');
    expect(toAsciiDigits('۱۱۴')).toBe('114');
  });
});

describe('searchSurahs', () => {
  it('returns nothing for an empty query', () => {
    expect(searchSurahs('')).toEqual([]);
    expect(searchSurahs('   ')).toEqual([]);
  });

  it('matches by surah number including Arabic-Indic digits', () => {
    expect(numbers('2')).toEqual([2]);
    expect(numbers('٢')).toEqual([2]);
    expect(numbers('11')[0]).toBe(11);
    expect(numbers('11')).toEqual(expect.arrayContaining([110, 111, 114]));
  });

  it('matches English names, translations and partial words', () => {
    expect(numbers('fatiha')).toContain(1);
    expect(numbers('cow')).toContain(2);
    expect(numbers('family of imran')).toContain(3);
  });

  it('matches Arabic with or without harakat, article or ta marbuta', () => {
    expect(numbers('الْفَاتِحَة')).toContain(1);
    expect(numbers('الفاتحه')).toContain(1);
    expect(numbers('فاتحة')).toContain(1);
    expect(numbers('البقرة')).toContain(2);
    expect(numbers('البقره')).toContain(2);
    expect(numbers('يس')).toContain(36);
  });

  it('tolerates transliteration spellings and typos', () => {
    expect(numbers('yaseen')).toContain(36);
    expect(numbers('muhammd')).toContain(47);
    expect(numbers('ibrahmm')).toContain(14);
  });

  it('ignores the Arabic article in transliterations', () => {
    expect(numbers('rahman')[0]).toBe(55);
    expect(numbers('kahf')).toContain(18);
    expect(numbers('ikhlas')[0]).toBe(112);
  });

  it('ranks exact names above prefix matches above fuzzy matches', () => {
    const nas = numbers('nas');
    expect(nas[0]).toBe(114);
    expect(nas).toContain(110);
  });

  it('returns no matches for unrelated text', () => {
    expect(searchSurahs('zzzzzz')).toEqual([]);
  });

  it('honours the limit and scores exact number matches highest', () => {
    expect(searchSurahs('a', undefined, 3)).toHaveLength(3);
    const baqarah = getSurahByNumber(2)!;
    expect(scoreSurahMatch(baqarah, '2')).toBe(1000);
    expect(scoreSurahMatch(baqarah, 'البقرة')).toBeGreaterThanOrEqual(900);
  });
});

describe('splitHighlight', () => {
  it('highlights every case-insensitive occurrence', () => {
    const segments = splitHighlight('His Mercy endures, mercy forever', 'MERCY');
    expect(segments.filter((s) => s.match).map((s) => s.text)).toEqual(['Mercy', 'mercy']);
    expect(joined('His Mercy endures, mercy forever', 'MERCY')).toBe(
      'His Mercy endures, mercy forever'
    );
  });

  it('matches across punctuation and hyphenation', () => {
    const segments = splitHighlight('Al-Fatihah is the opening', 'alfatihah');
    expect(segments[0]).toEqual({ text: 'Al-Fatihah', match: true });
  });

  it('highlights Arabic text typed without harakat or with ه for ة', () => {
    const text = 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    const segments = splitHighlight(text, 'الرحمن');
    expect(segments[0]?.match).toBe(true);
    expect(segments[0]?.text).toContain('ٱلرَّحْمَٰن');
    expect(joined(text, 'الرحمن')).toBe(text);

    const fatihah = 'الْفَاتِحَة';
    const fatihaSegments = splitHighlight(fatihah, 'الفاتحه');
    expect(fatihaSegments).toHaveLength(1);
    expect(fatihaSegments[0].match).toBe(true);
    expect(fatihaSegments[0].text).toBe(fatihah);
  });

  it('treats regex metacharacters literally', () => {
    const text = 'a.b axb';
    const segments = splitHighlight(text, 'a.b');
    expect(segments.filter((s) => s.match).map((s) => s.text)).toEqual(['a.b']);
    expect(joined(text, 'a.b')).toBe(text);
  });

  it('returns the whole text when there is no match or query is empty', () => {
    expect(splitHighlight('Al-Fatihah', 'zzz')).toEqual([
      { text: 'Al-Fatihah', match: false },
    ]);
    expect(splitHighlight('Al-Fatihah', '   ')).toEqual([
      { text: 'Al-Fatihah', match: false },
    ]);
    expect(splitHighlight('', 'mercy')).toEqual([{ text: '', match: false }]);
  });
});
