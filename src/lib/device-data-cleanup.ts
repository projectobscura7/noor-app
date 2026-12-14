/**
 * Local personal data cleanup for account deletion.
 *
 * Noor is offline-first: bookmarks, reading progress, prayer logs, dhikr
 * sessions/favorites, memorization progress, book notes, reading plan, the
 * Zakat calculator form and saved location all live in localStorage (and are
 * synced to the account). When the account is deleted the server rows are
 * gone, so the device copy must be removed too — otherwise a deleted user's
 * personal data stays readable on the device and could be uploaded to the next
 * account that signs in on it.
 *
 * Device preferences (language, theme, reader zoom/settings, install prompt)
 * and downloaded Quran content caches are intentionally kept.
 */

export const USER_DATA_STORAGE_KEYS: readonly string[] = [
  // Quran store: bookmarks, collections, read history, last read, reading plan,
  // daily goal, quran settings and downloaded flags.
  'quran-app-storage',
  // Noor store: signed-in user id + calculation method pointer.
  'noor-app-storage',
  // App settings: saved location name + coordinates, prayer method, etc.
  'noor-app-settings',
  // Prayer log (offline entries + sync bookkeeping).
  'noor-prayer-logs',
  'noor-prayer-log-dirty',
  'noor-prayer-log-sync-user',
  // Quran sync bookkeeping.
  'noor-quran-sync-user',
  'noor-claim-user',
  'noor-quran-pending-deletes',
  'noor-quran-synced-keys',
  // Dhikr store (favorites, progress, pending changes) + sync owner.
  'noor-dhikr-user',
  'noor-dhikr-sync-user',
  // Library book notes, marks and bookmarks.
  'noor-book-notes',
  // Memorization practice progress.
  'noor-memorization-v1',
  // Zakat calculator inputs (assets, liabilities, prices).
  'noor-zakat-v1',
];

export const USER_DATA_STORAGE_PREFIXES: readonly string[] = [
  // Per-ebook PDF bookmarks: `noor-pdf-bookmarks-<ebookId>`.
  'noor-pdf-bookmarks-',
];

type StorageLike = Pick<Storage, 'length' | 'key' | 'removeItem'>;

function defaultStorage(): StorageLike | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function isUserDataKey(key: string): boolean {
  return (
    USER_DATA_STORAGE_KEYS.includes(key) ||
    USER_DATA_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

/**
 * Remove every user-owned localStorage entry. Returns the keys that were
 * removed; storage failures are swallowed so sign-out/deletion still completes.
 */
export function clearLocalUserData(storage: StorageLike | undefined = defaultStorage()): string[] {
  if (!storage) return [];

  const keys: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && isUserDataKey(key)) keys.push(key);
    }
  } catch {
    return [];
  }

  const removed: string[] = [];
  for (const key of keys) {
    try {
      storage.removeItem(key);
      removed.push(key);
    } catch {
      // Best effort; continue removing the rest.
    }
  }
  return removed;
}
