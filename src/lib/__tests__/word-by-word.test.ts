import { describe, expect, it } from 'vitest';
import {
  mapWordByWordVerses,
  normalizeWordByWordLanguage,
} from '@/lib/word-by-word';

describe('normalizeWordByWordLanguage', () => {
  it('maps legacy edition ids to quran.com language codes', () => {
    expect(normalizeWordByWordLanguage('en.word')).toBe('en');
    expect(normalizeWordByWordLanguage('ur.jalandhry')).toBe('ur');
    expect(normalizeWordByWordLanguage('tr.diyanet')).toBe('tr');
    expect(normalizeWordByWordLanguage('id.indonesian')).toBe('id');
  });

  it('falls back to English for ids with no real word translation', () => {
    expect(normalizeWordByWordLanguage('fr.hamidullah')).toBe('en');
    expect(normalizeWordByWordLanguage('az.musayev')).toBe('en');
    expect(normalizeWordByWordLanguage('az.mammadaliyev')).toBe('en');
    expect(normalizeWordByWordLanguage('xx.whatever')).toBe('en');
    expect(normalizeWordByWordLanguage('')).toBe('en');
    expect(normalizeWordByWordLanguage(null)).toBe('en');
  });

  it('accepts supported codes directly and normalizes case/whitespace', () => {
    expect(normalizeWordByWordLanguage('bn')).toBe('bn');
    expect(normalizeWordByWordLanguage(' FA ')).toBe('fa');
    expect(normalizeWordByWordLanguage('ur.some-new-edition')).toBe('ur');
  });
});

describe('mapWordByWordVerses', () => {
  const verse = {
    verse_number: 2,
    verse_key: '1:2',
    words: [
      {
        position: 1,
        char_type_name: 'word',
        text_uthmani: 'الْحَمْدُ',
        translation: { text: 'All praise', language_name: 'English' },
        transliteration: { text: 'Alhamdu' },
      },
      {
        position: 2,
        char_type_name: 'end',
        text_uthmani: '٢',
        translation: { text: '', language_name: 'English' },
        transliteration: { text: '' },
      },
      {
        position: 3,
        char_type_name: 'word',
        text_uthmani: 'لِلَّهِ',
        translation: { text: 'is for Allah', language_name: 'English' },
        transliteration: { text: 'lillahi' },
      },
    ],
  };

  it('maps words, drops the ayah end marker and keeps order', () => {
    const payload = mapWordByWordVerses(1, 'en', [verse]);

    expect(payload).toEqual({
      surahNumber: 1,
      language: 'en',
      fallbackToEnglish: false,
      ayahs: [
        {
          numberInSurah: 2,
          words: [
            {
              position: 1,
              arabic: 'الْحَمْدُ',
              translation: 'All praise',
              transliteration: 'Alhamdu',
            },
            {
              position: 2,
              arabic: 'لِلَّهِ',
              translation: 'is for Allah',
              transliteration: 'lillahi',
            },
          ],
        },
      ],
    });
  });

  it('detects an English fallback when another language was requested', () => {
    expect(mapWordByWordVerses(1, 'ur', [verse]).fallbackToEnglish).toBe(true);
  });

  it('does not flag a fallback when the requested language came back', () => {
    const urduVerse = {
      ...verse,
      words: verse.words.map((word) => ({
        ...word,
        translation: { ...word.translation, language_name: 'Urdu' },
      })),
    };
    expect(mapWordByWordVerses(1, 'ur', [urduVerse]).fallbackToEnglish).toBe(false);
  });

  it('uses verse_key when verse_number is missing, skips empty verses and sorts', () => {
    const payload = mapWordByWordVerses(2, 'en', [
      { ...verse, verse_number: undefined, verse_key: '2:3' },
      { verse_key: '2:1', words: [] },
      {
        verse_number: 1,
        words: [
          {
            text_uthmani: 'الم',
            translation: { text: 'Alif Lam Meem' },
            transliteration: { text: 'Alif Lam Meem' },
          },
        ],
      },
    ]);

    expect(payload.ayahs.map((ayah) => ayah.numberInSurah)).toEqual([1, 3]);
    expect(payload.ayahs[1].words[0].arabic).toBe('الْحَمْدُ');
  });

  it('handles a malformed upstream payload without throwing', () => {
    expect(mapWordByWordVerses(1, 'en', null)).toEqual({
      surahNumber: 1,
      language: 'en',
      fallbackToEnglish: false,
      ayahs: [],
    });
  });
});
