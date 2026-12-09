/**
 * Word-by-word translation support backed by quran.com API v4.
 *
 * quran.com only provides real word-level translations for a handful of
 * languages. The app used to offer legacy alquran.cloud edition ids
 * (`en.word`, `fr.hamidullah`, …), several of which silently returned English
 * (or nothing). This module is the single place that normalizes those ids and
 * maps the upstream payload to the stable client shape.
 */

/** Languages with a genuine quran.com word-by-word translation. */
export const WORD_BY_WORD_LANGUAGES = ['en', 'ur', 'tr', 'id', 'bn', 'fa'] as const;
export type WordByWordLanguage = (typeof WORD_BY_WORD_LANGUAGES)[number];

export const DEFAULT_WORD_BY_WORD_LANGUAGE: WordByWordLanguage = 'en';

/** quran.com `translation.language_name` for each supported language. */
const LANGUAGE_NAMES: Record<WordByWordLanguage, string> = {
  en: 'english',
  ur: 'urdu',
  tr: 'turkish',
  id: 'indonesian',
  bn: 'bengali',
  fa: 'persian',
};

/** Legacy persisted edition ids (v2 store) → supported language code. */
const LEGACY_LANGUAGE_IDS: Record<string, WordByWordLanguage> = {
  'en.word': 'en',
  'ur.jalandhry': 'ur',
  'tr.diyanet': 'tr',
  'id.indonesian': 'id',
  'bn.bengali': 'bn',
  'fa.ansarian': 'fa',
  // These never had a real quran.com word translation; English is honest.
  'fr.hamidullah': 'en',
  'az.musayev': 'en',
  'az.mammadaliyev': 'en',
};

export const QURAN_COM_WORD_FIELDS = 'text_uthmani,translation,transliteration';
export const WORD_BY_WORD_PAGE_SIZE = 50;

function isSupported(value: string): value is WordByWordLanguage {
  return (WORD_BY_WORD_LANGUAGES as readonly string[]).includes(value);
}

/**
 * Accepts a supported code (`ur`), a legacy edition id (`ur.jalandhry`), or any
 * `xx.something` id whose prefix is supported. Everything else becomes English.
 */
export function normalizeWordByWordLanguage(value: unknown): WordByWordLanguage {
  if (typeof value !== 'string') return DEFAULT_WORD_BY_WORD_LANGUAGE;
  const raw = value.trim().toLowerCase();
  const legacy = LEGACY_LANGUAGE_IDS[raw];
  if (legacy) return legacy;
  if (isSupported(raw)) return raw;
  const prefix = raw.split('.')[0];
  return isSupported(prefix) ? prefix : DEFAULT_WORD_BY_WORD_LANGUAGE;
}

export interface WordByWordWord {
  position: number;
  arabic: string;
  translation: string;
  transliteration: string;
}

export interface WordByWordAyah {
  numberInSurah: number;
  words: WordByWordWord[];
}

export interface WordByWordPayload {
  surahNumber: number;
  language: WordByWordLanguage;
  /** True when the requested language came back in English. */
  fallbackToEnglish: boolean;
  ayahs: WordByWordAyah[];
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function verseNumber(raw: Record<string, unknown>): number | null {
  if (typeof raw.verse_number === 'number' && Number.isInteger(raw.verse_number)) {
    return raw.verse_number;
  }
  const key = asText(raw.verse_key);
  const match = key.match(/^\d+:(\d+)$/);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Map one quran.com verse. The trailing `end` marker (the ayah-number glyph)
 * carries no translation and is dropped. Word fields are optional so a
 * partially-filled upstream payload still renders what exists.
 */
function mapVerse(
  rawVerse: unknown,
  fallbackPosition: number
): { ayah: WordByWordAyah; detectedLanguage: string | null } | null {
  const verse = asRecord(rawVerse);
  if (!verse) return null;
  const numberInSurah = verseNumber(verse) ?? fallbackPosition;
  if (!Number.isInteger(numberInSurah) || numberInSurah < 1) return null;

  const rawWords = Array.isArray(verse.words) ? verse.words : [];
  const words: WordByWordWord[] = [];
  let detectedLanguage: string | null = null;

  for (const rawWord of rawWords) {
    const word = asRecord(rawWord);
    if (!word) continue;
    if (asText(word.char_type_name) === 'end') continue;

    const arabic = asText(word.text_uthmani);
    if (!arabic) continue;

    const translation = asRecord(word.translation);
    const transliteration = asRecord(word.transliteration);
    const languageName = asText(translation?.language_name).toLowerCase();
    if (!detectedLanguage && languageName) detectedLanguage = languageName;

    words.push({
      position: words.length + 1,
      arabic,
      translation: asText(translation?.text),
      transliteration: asText(transliteration?.text),
    });
  }

  if (words.length === 0) return null;
  return { ayah: { numberInSurah, words }, detectedLanguage };
}

/**
 * Map quran.com `verses/by_chapter` rows to the client payload. Detects the
 * language quran.com actually returned so the reader can disclose an English
 * fallback instead of pretending it is the requested language.
 */
export function mapWordByWordVerses(
  surahNumber: number,
  language: WordByWordLanguage,
  rawVerses: unknown
): WordByWordPayload {
  const verses = Array.isArray(rawVerses) ? rawVerses : [];
  const ayahs: WordByWordAyah[] = [];
  let detectedLanguage: string | null = null;

  for (let i = 0; i < verses.length; i++) {
    const mapped = mapVerse(verses[i], i + 1);
    if (!mapped) continue;
    if (!detectedLanguage) detectedLanguage = mapped.detectedLanguage;
    ayahs.push(mapped.ayah);
  }

  ayahs.sort((a, b) => a.numberInSurah - b.numberInSurah);

  const expected = LANGUAGE_NAMES[language];
  const fallbackToEnglish =
    language !== 'en' &&
    detectedLanguage !== null &&
    detectedLanguage !== expected;

  return { surahNumber, language, fallbackToEnglish, ayahs };
}

/** Page count guard: the longest surah needs six 50-verse pages. */
export const MAX_WORD_BY_WORD_PAGES = 12;
