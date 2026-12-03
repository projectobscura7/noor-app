import { DHIKR_SEARCH_FIELDS, type DhikrSearchField } from '@/lib/dhikr-config';

const ARABIC_DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

/**
 * Normalize a search query/haystack so Arabic can be found without harakat
 * and Latin text is case-insensitive.
 */
export function normalizeDhikrSearch(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(ARABIC_DIACRITICS, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Build the normalized searchText stored on each Dhikr content row. */
export function buildDhikrSearchText(
  fields: Partial<Record<DhikrSearchField, string | null | undefined>>
): string {
  return normalizeDhikrSearch(
    DHIKR_SEARCH_FIELDS.map((field) => fields[field] ?? '').join(' ')
  );
}
