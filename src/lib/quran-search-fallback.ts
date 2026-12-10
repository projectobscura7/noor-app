/**
 * Mapping for the quran.com v4 search fallback.
 *
 * alquran.cloud's global search returns HTTP 500 for some very common queries
 * (e.g. "الله", "محمد", "إيمان"), which surfaced to readers as a hard error.
 * quran.com's v4 search answers those queries, so the route falls back to it
 * when the primary fails and maps its result shape onto the app's existing
 * `matches` contract.
 */
import { surahs } from '@/data/surahs';

export interface QuranComTranslation {
  text?: string;
  language_name?: string;
}

export interface QuranComResult {
  verse_key?: string;
  text?: string;
  translations?: QuranComTranslation[];
}

export interface SearchMatch {
  number: number;
  numberInSurah: number;
  text: string;
  surah: { number: number; name: string; englishName: string };
  edition: { identifier: string; language: 'en' | 'ar'; type: 'translation' | 'quran' };
}

export interface MappedSearch {
  count: number;
  matches: SearchMatch[];
}

const SURAH_BY_NUMBER = new Map(surahs.map((surah) => [surah.number, surah]));

/** Global ayah index (1–6236) offsets, computed from the surah table. */
const SURAH_OFFSETS = new Map<number, number>();
{
  let running = 0;
  for (const surah of surahs) {
    SURAH_OFFSETS.set(surah.number, running);
    running += surah.numberOfAyahs;
  }
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Strip the highlight tags and footnote markers translations carry. */
export function stripTranslationMarkup(text: string): string {
  return text
    .replace(/<sup[^>]*>.*?<\/sup>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#39|apos);/gi, "'")
    .replace(/&([a-z]+);/gi, (entity, name: string) => ENTITIES[name.toLowerCase()] ?? entity)
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?])/g, '$1')
    .trim();
}

function pickTranslation(translations: QuranComResult['translations']): string {
  if (!Array.isArray(translations)) return '';
  const candidates = translations.filter(
    (translation) => typeof translation?.text === 'string' && translation.text.trim().length > 0
  );
  const preferred =
    candidates.find((translation) => translation.language_name === 'english') ?? candidates[0];
  return preferred ? stripTranslationMarkup(preferred.text as string) : '';
}

/**
 * Convert a quran.com v4 search payload into the route's response data.
 * `lang` selects the displayed text: English translations for the English UI,
 * the Arabic verse text for the Arabic reader.
 */
export function mapQuranComSearch(payload: unknown, lang: 'en' | 'ar'): MappedSearch {
  const search = (payload as { search?: { total_results?: unknown; results?: unknown } })?.search;
  const results = Array.isArray(search?.results) ? (search.results as QuranComResult[]) : [];

  const seen = new Set<string>();
  const matches: SearchMatch[] = [];

  for (const result of results) {
    const key = typeof result.verse_key === 'string' ? /^(\d{1,3}):(\d{1,3})$/.exec(result.verse_key) : null;
    if (!key) continue;

    const surahNumber = Number(key[1]);
    const ayahNumber = Number(key[2]);
    const surah = SURAH_BY_NUMBER.get(surahNumber);
    if (!surah || ayahNumber < 1 || ayahNumber > surah.numberOfAyahs) continue;

    const dedupeKey = `${surahNumber}:${ayahNumber}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const arabic = typeof result.text === 'string' ? result.text.trim() : '';
    const text = lang === 'en' ? pickTranslation(result.translations) || arabic : arabic;
    if (!text) continue;

    matches.push({
      number: (SURAH_OFFSETS.get(surahNumber) ?? 0) + ayahNumber,
      numberInSurah: ayahNumber,
      text,
      surah: { number: surah.number, name: surah.name, englishName: surah.englishName },
      edition:
        lang === 'en'
          ? { identifier: 'quran-com.en', language: 'en', type: 'translation' }
          : { identifier: 'quran-com.uthmani', language: 'ar', type: 'quran' },
    });
  }

  matches.sort(
    (a, b) => a.surah.number - b.surah.number || a.numberInSurah - b.numberInSurah
  );

  const total = typeof search?.total_results === 'number' ? search.total_results : 0;
  return { count: Math.max(total, matches.length), matches };
}
