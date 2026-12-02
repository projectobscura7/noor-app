/**
 * Pure helpers for bulk read-history upload.
 *
 * The Quran store keeps read verses as `"surah:ayah"` keys. After pulling the
 * server's progress rows, only the keys the server does not know about are sent
 * to `POST /api/progress/bulk`, in bounded chunks. Keys are validated and
 * deduplicated before they leave the browser.
 */

export interface ReadVerseRef {
  surahNumber: number;
  ayahNumber: number;
}

export function progressKey(verse: ReadVerseRef): string {
  return `${verse.surahNumber}:${verse.ayahNumber}`;
}

/** Parse a stored `surah:ayah` key, rejecting out-of-range or malformed values. */
export function parseProgressKey(key: string): ReadVerseRef | null {
  const match = /^(\d{1,3}):(\d{1,3})$/.exec(key.trim());
  if (!match) return null;
  const surahNumber = Number(match[1]);
  const ayahNumber = Number(match[2]);
  if (surahNumber < 1 || surahNumber > 114 || ayahNumber < 1) return null;
  return { surahNumber, ayahNumber };
}

/**
 * Local verse keys missing from the server, deduplicated and validated.
 * Order follows the local list so recently read verses keep their position.
 */
export function missingReadVerses(
  local: string[],
  remote: ReadVerseRef[]
): ReadVerseRef[] {
  const remoteKeys = new Set(remote.map(progressKey));
  const seen = new Set<string>();
  const missing: ReadVerseRef[] = [];

  for (const key of local) {
    const verse = parseProgressKey(key);
    if (!verse) continue;
    const canonical = progressKey(verse);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    if (remoteKeys.has(canonical)) continue;
    missing.push(verse);
  }

  return missing;
}

/** Split references into request-sized groups (default 500). */
export function chunkReadVerses(verses: ReadVerseRef[], size = 500): ReadVerseRef[][] {
  if (!Number.isFinite(size) || size < 1) return [];
  const chunks: ReadVerseRef[][] = [];
  for (let index = 0; index < verses.length; index += size) {
    chunks.push(verses.slice(index, index + size));
  }
  return chunks;
}
