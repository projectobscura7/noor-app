/**
 * Client-side Quran search helpers: surah name matching and result
 * highlighting.
 *
 * The upstream verse search only sees the literal query, so readers who type
 * Arabic without harakat (or with a plain ه instead of ة), or who spell a
 * surah name with a small typo ("yaseen", "fatiha", "rahman"), previously got
 * no surah match and no highlight. Everything here is deterministic and local.
 */
import type { SurahInfo } from '@/lib/quran-types';
import { surahs } from '@/data/surahs';

const ARABIC_LETTERS = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ARABIC_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
const ARABIC_DIACRITIC_CHAR = /[ؐ-ًؚ-ٰٟۖ-ۭ]/;
const TATWEEL = /ـ/g;
const COMBINING_MARKS = /[̀-ͯؐ-ًؚ-ٰٟۖ-ۭ]/;

/** Convert Arabic-Indic and Extended Arabic-Indic digits to ASCII digits. */
export function toAsciiDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

export function containsArabic(input: string): boolean {
  return ARABIC_LETTERS.test(input);
}

/**
 * Normalize Arabic for matching: drop harakat/tatweel, unify alef/ya/ta
 * marbuta/hamza seats, and collapse whitespace. "ٱلْفَاتِحَة" → "الفاتحه".
 */
export function normalizeArabic(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ء/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalize Latin transliterations for matching: strip accents and
 * punctuation/hyphens/spaces, lowercase. "Al-Fatihah" → "alfatihah".
 */
export function normalizeLatin(input: string): string {
  return input
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Collapse common transliteration vowel spellings (ee/oo/aa). */
function foldLatin(compact: string): string {
  return compact.replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/aa/g, 'a');
}

const LATIN_ARTICLES = ['ash', 'ath', 'adh', 'al', 'ar', 'an', 'as', 'at', 'ad', 'az'];

/** Strip a leading sun/moon-letter article ("Ar-Rahman" → "rahman"). */
function stripLatinArticle(compact: string): string {
  for (const article of LATIN_ARTICLES) {
    if (compact.startsWith(article) && compact.length - article.length >= 3) {
      return compact.slice(article.length);
    }
  }
  return compact;
}

function stripArabicArticle(compact: string): string {
  return compact.startsWith('ال') && compact.length >= 4 ? compact.slice(2) : compact;
}

function latinVariants(normalized: string): string[] {
  const folded = foldLatin(normalized);
  const bare = stripLatinArticle(folded);
  return bare !== folded ? [folded, bare] : [folded];
}

function arabicVariants(normalized: string): string[] {
  const compact = normalized.replace(/\s+/g, '');
  const bare = stripArabicArticle(compact);
  return bare !== compact ? [compact, bare] : [compact];
}

/** Bounded Levenshtein distance; returns max + 1 when the bound is exceeded. */
function boundedLevenshtein(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  if (a === b) return 0;
  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }
  return prev[b.length];
}

/** Score one normalized query/candidate pair; 0 means no match. */
function scorePair(q: string, candidate: string): number {
  if (!q || !candidate) return 0;
  if (candidate === q) return 900;
  if (candidate.startsWith(q)) return 800;
  if (candidate.includes(q)) return 700;
  if (q.length >= 4) {
    const maxDistance = q.length >= 7 ? 2 : 1;
    const distance = boundedLevenshtein(q, candidate, maxDistance);
    if (distance <= maxDistance) return 500 - distance * 50;
  }
  return 0;
}

function scoreVariants(queryVariants: string[], candidateVariants: string[]): number {
  let best = 0;
  for (const q of queryVariants) {
    for (const candidate of candidateVariants) {
      best = Math.max(best, scorePair(q, candidate));
    }
  }
  return best;
}

/**
 * Relevance score for a surah against a free-text query (number, Arabic name,
 * English transliteration, or English meaning). Higher is better; 0 = miss.
 */
export function scoreSurahMatch(surah: SurahInfo, rawQuery: string): number {
  const query = rawQuery.trim();
  if (!query) return 0;

  let best = 0;
  const digits = toAsciiDigits(query);
  if (/^\d+$/.test(digits)) {
    const value = Number(digits);
    if (value === surah.number) best = 1000;
    else if (digits.length >= 2 && String(surah.number).startsWith(digits)) best = 800;
  }

  const letterPart = digits.replace(/\d/g, '');
  if (!letterPart.trim()) return best;

  if (containsArabic(letterPart)) {
    const queryVariants = arabicVariants(normalizeArabic(query));
    best = Math.max(best, scoreVariants(queryVariants, arabicVariants(normalizeArabic(surah.name))));
  } else {
    const queryVariants = latinVariants(normalizeLatin(query));
    for (const field of [surah.englishName, surah.englishNameTranslation]) {
      best = Math.max(best, scoreVariants(queryVariants, latinVariants(normalizeLatin(field))));
    }
  }

  return best;
}

/** Ranked surah matches: exact number/name first, then prefix, substring, fuzzy. */
export function searchSurahs(
  rawQuery: string,
  list: readonly SurahInfo[] = surahs,
  limit?: number
): SurahInfo[] {
  const query = rawQuery.trim();
  if (!query) return [];

  const scored: { surah: SurahInfo; score: number }[] = [];
  for (const surah of list) {
    const score = scoreSurahMatch(surah, query);
    if (score > 0) scored.push({ surah, score });
  }

  scored.sort((a, b) => b.score - a.score || a.surah.number - b.surah.number);
  const ranked = scored.map((entry) => entry.surah);
  return typeof limit === 'number' ? ranked.slice(0, limit) : ranked;
}

export type HighlightMode = 'ar' | 'latin';

export interface HighlightSegment {
  text: string;
  match: boolean;
}

function normalizeHighlightChar(ch: string, mode: HighlightMode): string {
  if (mode === 'ar') {
    if (ARABIC_DIACRITIC_CHAR.test(ch) || ch === 'ـ') return '';
    switch (ch) {
      case 'أ':
      case 'إ':
      case 'آ':
      case 'ٱ':
        return 'ا';
      case 'ى':
        return 'ي';
      case 'ة':
        return 'ه';
      case 'ؤ':
        return 'و';
      case 'ئ':
        return 'ي';
      case 'ء':
        return '';
      default:
        return /[\p{L}\p{N}]/u.test(ch) ? ch : '';
    }
  }
  const base = ch.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
  return /[\p{L}\p{N}]/u.test(base) ? base : '';
}

function normalizeForHighlight(text: string, mode: HighlightMode): { norm: string; map: number[] } {
  let norm = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const normalized = normalizeHighlightChar(text[i], mode);
    if (!normalized) continue;
    for (const char of normalized) {
      norm += char;
      map.push(i);
    }
  }
  return { norm, map };
}

/**
 * Split `text` into plain and highlighted segments for `query`, matching
 * diacritic/tatweel/letter-form-insensitively for Arabic and
 * accent/case/punctuation-insensitively for Latin text. Never interprets the
 * query as a regular expression.
 */
export function splitHighlight(
  text: string,
  query: string,
  mode?: HighlightMode
): HighlightSegment[] {
  if (!text || !query.trim()) return [{ text, match: false }];
  const resolvedMode: HighlightMode = mode ?? (containsArabic(query) ? 'ar' : 'latin');

  const { norm, map } = normalizeForHighlight(text, resolvedMode);
  const queryNorm = normalizeForHighlight(query, resolvedMode).norm;
  if (!queryNorm || !norm) return [{ text, match: false }];

  const ranges: { start: number; end: number }[] = [];
  let from = 0;
  while (from <= norm.length - queryNorm.length) {
    const pos = norm.indexOf(queryNorm, from);
    if (pos === -1) break;
    const start = map[pos];
    let end = map[pos + queryNorm.length - 1] + 1;
    // Keep trailing harakat/combining marks attached to the matched letters.
    while (end < text.length && COMBINING_MARKS.test(text[end])) end++;
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else ranges.push({ start, end });
    from = pos + queryNorm.length;
  }

  if (ranges.length === 0) return [{ text, match: false }];

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const range of ranges) {
    if (range.start > cursor) {
      segments.push({ text: text.slice(cursor, range.start), match: false });
    }
    segments.push({ text: text.slice(range.start, range.end), match: true });
    cursor = range.end;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor), match: false });
  return segments;
}
