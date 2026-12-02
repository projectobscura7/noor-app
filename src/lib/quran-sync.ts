/**
 * Pure reconciliation helpers for Quran user-data sync.
 *
 * The browser store is the offline source of truth; the server is the
 * cross-device source of truth. Bookmarks and collections are matched by a
 * natural key (ayah + collection, or collection name) because local ids are
 * UUIDs while server ids are cuids. The hook in
 * `src/hooks/use-quran-sync.ts` applies these results and pushes the diff.
 */
import type { Bookmark, BookmarkCollection } from '@/lib/quran-types';

export interface RemoteBookmark {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  collectionId: string | null;
  note: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface RemoteCollection {
  id: string;
  name: string;
  description: string | null;
  color: string;
  createdAt: string;
  updatedAt?: string;
}

export interface RemoteProgress {
  surahNumber: number;
  ayahNumber: number;
  readAt: string;
}

export interface LocalSnapshot {
  bookmarks: Bookmark[];
  collections: BookmarkCollection[];
}

export function bookmarkKey(bookmark: {
  surahNumber: number;
  ayahNumber: number;
  collectionId?: string | null;
}): string {
  return `${bookmark.surahNumber}:${bookmark.ayahNumber}:${bookmark.collectionId ?? ''}`;
}

export function collectionKey(collection: Pick<BookmarkCollection, 'name'>): string {
  return collection.name.trim();
}

/**
 * Merge the server catalog into the local one.
 * - Collections match by trimmed name (the server enforces name uniqueness).
 * - `idMap` lets the caller rewrite local bookmark collection ids.
 * - Local-only collections are preserved so they can be uploaded.
 */
export function mergeCollections(
  local: BookmarkCollection[],
  remote: RemoteCollection[]
): { collections: BookmarkCollection[]; idMap: Map<string, string> } {
  const idMap = new Map<string, string>();
  const byName = new Map<string, BookmarkCollection>();
  for (const collection of local) byName.set(collectionKey(collection), collection);

  const merged = [...local];
  for (const row of remote) {
    const key = collectionKey(row);
    const match = byName.get(key);
    if (match) {
      idMap.set(match.id, row.id);
      const index = merged.findIndex((collection) => collection.id === match.id);
      if (index >= 0) {
        // Collection metadata has no write endpoint yet, so a matched name is
        // considered in sync; only a newer server copy replaces the details.
        const localTime = Date.parse(match.updatedAt ?? '');
        const remoteTime = Date.parse(row.updatedAt ?? '');
        const localWins =
          !Number.isFinite(localTime) ||
          !Number.isFinite(remoteTime) ||
          localTime >= remoteTime;
        const next: BookmarkCollection = localWins
          ? {
              ...match,
              id: row.id,
              name: row.name,
              description: match.updatedAt
                ? match.description
                : (row.description ?? match.description),
              color: match.updatedAt ? match.color : row.color || match.color,
              createdAt: row.createdAt,
              updatedAt: match.updatedAt ?? row.updatedAt,
              dirty: false,
            }
          : {
              id: row.id,
              name: row.name,
              description: row.description ?? undefined,
              color: row.color,
              createdAt: row.createdAt,
              updatedAt: row.updatedAt ?? row.createdAt,
              dirty: false,
            };
        merged[index] = next;
        byName.set(key, next);
      }
    } else {
      const next: BookmarkCollection = {
        id: row.id,
        name: row.name,
        description: row.description ?? undefined,
        color: row.color,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt ?? row.createdAt,
        dirty: false,
      };
      merged.push(next);
      byName.set(key, next);
    }
  }

  // A local duplicate name can exist from an older import; keep the first.
  const seen = new Set<string>();
  const collections = merged.filter((collection) => {
    const key = collectionKey(collection);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return { collections, idMap };
}

/**
 * Merge server bookmarks into the local list.
 * - Rows match by (surah, ayah, collection).
 * - A non-empty local note wins; otherwise the server note fills the gap.
 * - Local-only bookmarks are preserved for upload.
 */
export function mergeBookmarks(
  local: Bookmark[],
  remote: RemoteBookmark[],
  collectionIdMap: Map<string, string> = new Map()
): Bookmark[] {
  const remappedLocal = local.map((bookmark) => ({
    ...bookmark,
    collectionId:
      bookmark.collectionId && collectionIdMap.has(bookmark.collectionId)
        ? collectionIdMap.get(bookmark.collectionId)
        : bookmark.collectionId,
  }));

  const remoteByKey = new Map(remote.map((row) => [bookmarkKey(row), row]));
  const merged: Bookmark[] = [];
  const seen = new Set<string>();

  for (const bookmark of remappedLocal) {
    const key = bookmarkKey(bookmark);
    if (seen.has(key)) continue;
    seen.add(key);
    const row = remoteByKey.get(key);
    if (row) {
      // Newest edit wins. A local row with no `updatedAt` predates this
      // feature and keeps the old rule (a non-empty local note wins, while the
      // server fills an empty one) so offline notes are never dropped.
      const localTime = Date.parse(bookmark.updatedAt ?? '');
      const remoteTime = Date.parse(row.updatedAt ?? '');
      const localWins =
        !Number.isFinite(localTime) ||
        !Number.isFinite(remoteTime) ||
        localTime >= remoteTime;
      const note = localWins
        ? bookmark.updatedAt
          ? (bookmark.note ?? undefined)
          : bookmark.note?.trim()
            ? bookmark.note
            : (row.note ?? undefined)
        : (row.note ?? undefined);

      merged.push({
        id: row.id,
        surahNumber: row.surahNumber,
        ayahNumber: row.ayahNumber,
        collectionId: row.collectionId ?? undefined,
        note,
        createdAt: row.createdAt,
        updatedAt: localWins ? (bookmark.updatedAt ?? row.updatedAt) : row.updatedAt,
        dirty: localWins && (note ?? '') !== (row.note ?? ''),
      });
    } else {
      merged.push(bookmark);
    }
  }

  for (const row of remote) {
    const key = bookmarkKey(row);
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      id: row.id,
      surahNumber: row.surahNumber,
      ayahNumber: row.ayahNumber,
      collectionId: row.collectionId ?? undefined,
      note: row.note ?? undefined,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt ?? row.createdAt,
      dirty: false,
    });
  }

  return merged;
}

/**
 * Pick the note for two copies of the same bookmark during an account claim.
 * The newer revision wins (including a deliberate clear → null); on a tie or
 * missing timestamps the account note is kept unless it is empty.
 */
export function resolveClaimedNote(
  account: { note: string | null; updatedAt?: string | Date },
  device: { note: string | null; updatedAt?: string | Date }
): string | null {
  const toTime = (value: string | Date | undefined): number => {
    if (!value) return Number.NaN;
    return value instanceof Date ? value.getTime() : Date.parse(value);
  };
  const accountTime = toTime(account.updatedAt);
  const deviceTime = toTime(device.updatedAt);
  if (Number.isFinite(deviceTime) && (!Number.isFinite(accountTime) || deviceTime > accountTime)) {
    return device.note ?? null;
  }
  return account.note?.trim() ? account.note : (device.note ?? null);
}

export interface SyncedKeys {
  bookmarks: Set<string>;
  collections: Set<string>;
}

export function remoteBookmarkKeys(rows: RemoteBookmark[]): Set<string> {
  return new Set(rows.map(bookmarkKey));
}

export function remoteCollectionKeys(rows: RemoteCollection[]): Set<string> {
  return new Set(rows.map(collectionKey));
}

/**
 * Remove local rows that were synced before but no longer exist on the server
 * (deleted from another device). A row edited locally since then (`dirty`) is
 * kept and re-uploaded — an edit is treated as newer than a delete.
 *
 * When a deleted collection is pruned, its bookmarks are uncategorized, which
 * mirrors the server's DELETE behaviour and keeps their natural keys aligned
 * with the remaining server rows.
 */
export function pruneRemoteDeletions(
  local: { bookmarks: Bookmark[]; collections: BookmarkCollection[] },
  previous: SyncedKeys,
  remote: { bookmarks: RemoteBookmark[]; collections: RemoteCollection[] }
): {
  bookmarks: Bookmark[];
  collections: BookmarkCollection[];
  removedBookmarks: number;
  removedCollections: number;
} {
  const remoteBookmarkKeySet = remoteBookmarkKeys(remote.bookmarks);
  const remoteCollectionKeySet = remoteCollectionKeys(remote.collections);

  const removedCollectionIds = new Set<string>();
  const collections = local.collections.filter((collection) => {
    const key = collectionKey(collection);
    if (!previous.collections.has(key) || remoteCollectionKeySet.has(key)) return true;
    if (collection.dirty) return true; // edited locally → keep and re-upload
    removedCollectionIds.add(collection.id);
    return false;
  });

  let removedBookmarks = 0;
  const bookmarks: Bookmark[] = [];
  for (const bookmark of local.bookmarks) {
    const originalKey = bookmarkKey(bookmark);
    const wasSynced = previous.bookmarks.has(originalKey);
    const next =
      bookmark.collectionId && removedCollectionIds.has(bookmark.collectionId)
        ? { ...bookmark, collectionId: undefined }
        : bookmark;
    const stillRemote =
      remoteBookmarkKeySet.has(bookmarkKey(next)) || remoteBookmarkKeySet.has(originalKey);

    if (wasSynced && !stillRemote && !bookmark.dirty) {
      removedBookmarks++;
      continue;
    }
    bookmarks.push(next);
  }

  return {
    bookmarks,
    collections,
    removedBookmarks,
    removedCollections: removedCollectionIds.size,
  };
}

/** Rows present in the previous synced snapshot but gone locally must be deleted. */
export function diffRemoved(previous: LocalSnapshot, next: LocalSnapshot): LocalSnapshot {
  const nextBookmarkKeys = new Set(next.bookmarks.map(bookmarkKey));
  const nextCollectionKeys = new Set(next.collections.map(collectionKey));
  return {
    bookmarks: previous.bookmarks.filter(
      (bookmark) => !nextBookmarkKeys.has(bookmarkKey(bookmark))
    ),
    collections: previous.collections.filter(
      (collection) => !nextCollectionKeys.has(collectionKey(collection))
    ),
  };
}

export function mergeReadVerses(local: string[], remote: RemoteProgress[]): string[] {
  const keys = new Set(local);
  for (const row of remote) keys.add(`${row.surahNumber}:${row.ayahNumber}`);
  return [...keys];
}

/** Most recently read verse on the server (null when there is no history). */
export function latestProgress(
  remote: RemoteProgress[]
): { surahNumber: number; ayahNumber: number } | null {
  if (remote.length === 0) return null;
  const latest = [...remote].sort((a, b) => b.readAt.localeCompare(a.readAt))[0];
  return { surahNumber: latest.surahNumber, ayahNumber: latest.ayahNumber };
}
