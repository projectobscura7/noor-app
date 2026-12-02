import { describe, expect, it } from 'vitest';
import {
  bookmarkKey,
  diffRemoved,
  latestProgress,
  mergeBookmarks,
  mergeCollections,
  mergeReadVerses,
  type RemoteBookmark,
  type RemoteCollection,
  type RemoteProgress,
} from '@/lib/quran-sync';
import type { Bookmark, BookmarkCollection } from '@/lib/quran-types';

const localCollection = (id: string, name: string): BookmarkCollection => ({
  id,
  name,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const localBookmark = (
  id: string,
  surah: number,
  ayah: number,
  collectionId?: string,
  note?: string
): Bookmark => ({
  id,
  surahNumber: surah,
  ayahNumber: ayah,
  collectionId,
  note,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const remoteCollection = (id: string, name: string): RemoteCollection => ({
  id,
  name,
  description: null,
  color: '#059669',
  createdAt: '2026-01-01T00:00:00.000Z',
});

const remoteBookmark = (
  id: string,
  surah: number,
  ayah: number,
  collectionId: string | null = null,
  note: string | null = null
): RemoteBookmark => ({
  id,
  surahNumber: surah,
  ayahNumber: ayah,
  collectionId,
  note,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('quran sync reconciliation', () => {
  it('matches collections by trimmed name and maps local ids to server ids', () => {
    const { collections, idMap } = mergeCollections(
      [localCollection('local-1', ' Read Later '), localCollection('local-2', 'Offline only')],
      [remoteCollection('srv-1', 'Read Later'), remoteCollection('srv-2', 'Favorites')]
    );

    expect(idMap.get('local-1')).toBe('srv-1');
    expect(collections.map((c) => c.name).sort()).toEqual(
      ['Favorites', 'Offline only', 'Read Later'].sort()
    );
    expect(collections.find((c) => c.name === 'Read Later')?.id).toBe('srv-1');
  });

  it('merges bookmarks by natural key, remaps collections, and keeps local notes', () => {
    const idMap = new Map([['local-1', 'srv-1']]);
    const merged = mergeBookmarks(
      [
        localBookmark('b-local', 2, 255, 'local-1', 'my note'),
        localBookmark('b-offline', 1, 1, undefined, 'offline'),
      ],
      [remoteBookmark('b-srv', 2, 255, 'srv-1', 'server note'), remoteBookmark('b-new', 3, 1)],
      idMap
    );

    expect(merged).toHaveLength(3);
    const matched = merged.find((b) => b.surahNumber === 2 && b.ayahNumber === 255);
    expect(matched).toMatchObject({ id: 'b-srv', collectionId: 'srv-1', note: 'my note' });
    expect(merged.find((b) => b.surahNumber === 1)?.id).toBe('b-offline');
    expect(merged.find((b) => b.surahNumber === 3)?.id).toBe('b-new');
  });

  it('fills a missing local note from the server', () => {
    const merged = mergeBookmarks(
      [localBookmark('b-local', 1, 1, undefined, '')],
      [remoteBookmark('b-srv', 1, 1, null, 'server note')]
    );
    expect(merged[0]).toMatchObject({ id: 'b-srv', note: 'server note' });
  });

  it('detects removals by natural key, ignoring id churn', () => {
    const previous = {
      bookmarks: [localBookmark('old-id', 1, 1), localBookmark('keep', 2, 2)],
      collections: [localCollection('c1', 'Keep'), localCollection('c2', 'Gone')],
    };
    const next = {
      bookmarks: [localBookmark('new-id', 1, 1), localBookmark('keep', 2, 2)],
      collections: [localCollection('c1', 'Keep')],
    };

    const removed = diffRemoved(previous, next);
    expect(removed.bookmarks).toEqual([]);
    expect(removed.collections.map((c) => c.name)).toEqual(['Gone']);
  });

  it('merges and sorts reading history', () => {
    const remote: RemoteProgress[] = [
      { surahNumber: 2, ayahNumber: 255, readAt: '2026-01-02T00:00:00.000Z' },
      { surahNumber: 1, ayahNumber: 1, readAt: '2026-01-01T00:00:00.000Z' },
    ];

    expect(mergeReadVerses(['1:1', '3:5'], remote).sort()).toEqual(['1:1', '2:255', '3:5']);
    expect(latestProgress(remote)).toEqual({ surahNumber: 2, ayahNumber: 255 });
    expect(latestProgress([])).toBeNull();
  });

  it('builds a stable natural key', () => {
    expect(bookmarkKey(localBookmark('x', 2, 255, 'c1'))).toBe('2:255:c1');
    expect(bookmarkKey(localBookmark('x', 2, 255))).toBe('2:255:');
  });
});
