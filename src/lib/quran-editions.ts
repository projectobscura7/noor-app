/**
 * Valid edition/translation ID allowlists for Quran API proxy routes.
 * Prevents arbitrary strings from creating unbounded cache keys.
 *
 * Phase C3: the static sets below are the always-available fallback. Admin-added
 * editions live in the `Edition` table and are registered here on cold start
 * (see `lib/seed-helpers.ts`), so the sanitizers accept them without a deploy.
 */

/** Shape of an edition registered at runtime (from the DB `Edition` table). */
export interface RegisteredEdition {
  id: string;
  /** 'translation' | 'tafsir' (extendable, e.g. 'arabic' for script variants) */
  kind: string;
  name?: string;
  language?: string;
}

/** Edition id safety: bounded length, safe charset — rejects junk/path-like ids. */
const EDITION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;

/** Runtime registry of DB-backed editions (id → meta). */
const dynamicEditions = new Map<string, RegisteredEdition>();

/**
 * Register a DB-backed edition so the sanitizers accept it.
 * Ignores malformed ids so a bad row can never poison the allowlist.
 */
export function registerEdition(edition: RegisteredEdition): boolean {
  if (!edition?.id || !EDITION_ID_RE.test(edition.id)) return false;
  dynamicEditions.set(edition.id, edition);
  return true;
}

/** All currently registered DB-backed editions (for admin/catalog endpoints). */
export function getRegisteredEditions(): RegisteredEdition[] {
  return Array.from(dynamicEditions.values());
}

/** Test/utility hook — drops the runtime registry (static sets remain). */
export function clearRegisteredEditions(): void {
  dynamicEditions.clear();
}

/** Remove a DB-backed edition from the runtime registry (static sets remain valid). */
export function unregisterEdition(id: string): boolean {
  return dynamicEditions.delete(id);
}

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

/** Dynamic kind for a DB-registered edition id, or null. */
function dynamicKind(edition: string): string | null {
  return dynamicEditions.get(edition)?.kind ?? null;
}

export function isValidArabicEdition(edition: string): boolean {
  return ARABIC_EDITIONS.has(edition) || dynamicKind(edition) === 'arabic';
}

export function isValidTranslationEdition(edition: string): boolean {
  // DB-registered translations are accepted; tafsir ids are never translations
  if (dynamicKind(edition) === 'translation') return true;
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
