/**
 * Valid edition/translation ID allowlists for Quran API proxy routes.
 * Prevents arbitrary strings from creating unbounded cache keys.
 */

const ARABIC_EDITIONS = new Set([
  'quran-uthmani',
  'quran-simple',
  'quran-tajweed',
  'quran-uthmani-min',
]);

// All known translation edition IDs (subset of api.alquran.cloud editions)
const TRANSLATION_EDITIONS = new Set([
  // English
  'en.sahih', 'en.yusufali', 'en.pickthall', 'en.asad', 'en.itani', 'en.transliteration',
  // South Caucasian
  'az.musayev', 'az.mammadaliyev',
  // Asian
  'ur.jalandhry', 'tr.diyanet', 'ms.basmeih', 'id.indonesian', 'bn.bengali', 'hi.hindi',
  // European
  'fr.hamidullah', 'es.bornez', 'de.aburida', 'it.piccardo', 'ru.kuliev', 'sv.bernstrom',
  // African
  'am.sadiq', 'ha.gumi',
  // Word-by-word
  'en.word',
  // Tajweed
  'quran-tajweed',
]);

export function isValidArabicEdition(edition: string): boolean {
  return ARABIC_EDITIONS.has(edition);
}

export function isValidTranslationEdition(edition: string): boolean {
  return TRANSLATION_EDITIONS.has(edition) || ARABIC_EDITIONS.has(edition);
}

/** Sanitize edition param — returns valid edition or null */
export function sanitizeEdition(raw: string | null, fallback: string): string {
  if (!raw) return fallback;
  if (isValidArabicEdition(raw) || isValidTranslationEdition(raw)) return raw;
  return fallback;
}

/** Sanitize comma-separated translation list — drops invalid IDs */
export function sanitizeTranslations(raw: string | null, fallback = 'en.sahih'): string[] {
  if (!raw) return [fallback];
  const ids = raw.split(',').map(t => t.trim()).filter(Boolean);
  const valid = ids.filter(id => isValidTranslationEdition(id) || isValidArabicEdition(id));
  return valid.length > 0 ? valid : [fallback];
}
