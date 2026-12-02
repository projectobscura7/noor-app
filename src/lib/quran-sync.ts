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
}

export interface RemoteCollection {
  id: string;
  name: string;
  description: string | null;
  color: string;
  createdAt: string;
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
        const next: BookmarkCollection = {
          id: row.id,
          name: row.name,
          description: row.description ?? match.description,
          color: row.color || match.color,
          createdAt: row.createdAt,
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
      merged.push({
        id: row.id,
        surahNumber: row.surahNumber,
        ayahNumber: row.ayahNumber,
        collectionId: row.collectionId ?? undefined,
        note: bookmark.note?.trim() ? bookmark.note : (row.note ?? undefined),
        createdAt: row.createdAt,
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
    });
  }

  return merged;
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
