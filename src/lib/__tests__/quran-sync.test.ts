import { describe, expect, it } from 'vitest';
import {
  bookmarkKey,
  diffRemoved,
  latestProgress,
  mergeBookmarks,
  mergeCollections,
  mergeReadVerses,
  pruneRemoteDeletions,
  remoteBookmarkKeys,
  remoteCollectionKeys,
  resolveClaimedNote,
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

describe('bookmark conflict timestamps', () => {
  const baseLocal = (overrides: Partial<Bookmark>): Bookmark => ({
    ...localBookmark('b-local', 1, 1, undefined, 'local note'),
    ...overrides,
  });
  const baseRemote = (overrides: Partial<RemoteBookmark>): RemoteBookmark => ({
    ...remoteBookmark('b-srv', 1, 1, null, 'server note'),
    ...overrides,
  });

  it('lets the newer server note replace an older local edit', () => {
    const merged = mergeBookmarks(
      [baseLocal({ updatedAt: '2026-01-02T00:00:00.000Z' })],
      [baseRemote({ updatedAt: '2026-01-03T00:00:00.000Z' })]
    );

    expect(merged[0]).toMatchObject({
      note: 'server note',
      updatedAt: '2026-01-03T00:00:00.000Z',
      dirty: false,
    });
  });

  it('keeps a newer local edit and marks it for upload', () => {
    const merged = mergeBookmarks(
      [baseLocal({ updatedAt: '2026-01-04T00:00:00.000Z', note: 'edited here' })],
      [baseRemote({ updatedAt: '2026-01-03T00:00:00.000Z' })]
    );

    expect(merged[0]).toMatchObject({
      note: 'edited here',
      updatedAt: '2026-01-04T00:00:00.000Z',
      dirty: true,
    });
  });

  it('lets a newer local clear win over an older server note', () => {
    const merged = mergeBookmarks(
      [baseLocal({ updatedAt: '2026-01-04T00:00:00.000Z', note: undefined })],
      [baseRemote({ updatedAt: '2026-01-03T00:00:00.000Z' })]
    );

    expect(merged[0].note).toBeUndefined();
    expect(merged[0].dirty).toBe(true);
  });

  it('keeps the local copy on an equal timestamp', () => {
    const merged = mergeBookmarks(
      [baseLocal({ updatedAt: '2026-01-03T00:00:00.000Z', note: 'local tie' })],
      [baseRemote({ updatedAt: '2026-01-03T00:00:00.000Z' })]
    );

    expect(merged[0]).toMatchObject({ note: 'local tie', dirty: true });
  });

  it('keeps the legacy rule for local rows without a timestamp', () => {
    const merged = mergeBookmarks(
      [baseLocal({ note: 'legacy note' })],
      [baseRemote({ updatedAt: '2026-01-03T00:00:00.000Z', note: 'server note' })]
    );

    expect(merged[0]).toMatchObject({ note: 'legacy note', dirty: true });
  });
});

describe('remote deletion pruning', () => {
  const collection = (id: string, name: string, dirty = false): BookmarkCollection => ({
    id,
    name,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...(dirty ? { dirty: true } : {}),
  });
  const bookmark = (
    id: string,
    surah: number,
    ayah: number,
    collectionId?: string,
    dirty = false
  ): Bookmark => ({
    id,
    surahNumber: surah,
    ayahNumber: ayah,
    collectionId,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...(dirty ? { dirty: true } : {}),
  });

  it('removes clean rows that disappeared from the server', () => {
    const result = pruneRemoteDeletions(
      {
        bookmarks: [bookmark('b1', 1, 1), bookmark('b2', 2, 2, undefined, true)],
        collections: [],
      },
      {
        bookmarks: new Set(['1:1:', '2:2:']),
        collections: new Set(),
      },
      { bookmarks: [], collections: [] }
    );

    expect(result.bookmarks.map((row) => row.id)).toEqual(['b2']);
    expect(result.removedBookmarks).toBe(1);
  });

  it('keeps rows that were never synced', () => {
    const result = pruneRemoteDeletions(
      { bookmarks: [bookmark('local-only', 3, 3)], collections: [] },
      { bookmarks: new Set(), collections: new Set() },
      { bookmarks: [], collections: [] }
    );

    expect(result.bookmarks).toHaveLength(1);
    expect(result.removedBookmarks).toBe(0);
  });

  it('prunes a deleted collection and uncategorizes surviving bookmarks', () => {
    const result = pruneRemoteDeletions(
      {
        bookmarks: [
          bookmark('survivor', 1, 1, 'c1'),
          bookmark('collided', 2, 2, 'c1'),
        ],
        collections: [collection('c1', 'Favorites')],
      },
      {
        bookmarks: new Set(['1:1:c1', '2:2:c1']),
        collections: new Set(['Favorites']),
      },
      {
        bookmarks: [remoteBookmark('srv-survivor', 1, 1, null)],
        collections: [],
      }
    );

    expect(result.collections).toEqual([]);
    expect(result.removedCollections).toBe(1);
    expect(result.bookmarks).toEqual([
      expect.objectContaining({ id: 'survivor', collectionId: undefined }),
    ]);
    expect(result.removedBookmarks).toBe(1);
  });

  it('keeps a dirty collection that was deleted elsewhere', () => {
    const result = pruneRemoteDeletions(
      { bookmarks: [], collections: [collection('c1', 'Renamed locally', true)] },
      { bookmarks: new Set(), collections: new Set(['Renamed locally']) },
      { bookmarks: [], collections: [] }
    );

    expect(result.collections).toHaveLength(1);
    expect(result.removedCollections).toBe(0);
  });

  it('builds key sets for the persisted sync state', () => {
    expect([...remoteBookmarkKeys([remoteBookmark('r1', 1, 1)])]).toEqual(['1:1:']);
    expect([...remoteCollectionKeys([remoteCollection('r2', ' Favorites ')])]).toEqual([
      'Favorites',
    ]);
  });
});

describe('claim note resolution', () => {
  it('takes a newer device note', () => {
    expect(
      resolveClaimedNote(
        { note: 'account', updatedAt: '2026-01-01T00:00:00.000Z' },
        { note: 'device', updatedAt: '2026-01-02T00:00:00.000Z' }
      )
    ).toBe('device');
  });

  it('takes a newer device clear (null)', () => {
    expect(
      resolveClaimedNote(
        { note: 'account', updatedAt: '2026-01-01T00:00:00.000Z' },
        { note: null, updatedAt: '2026-01-02T00:00:00.000Z' }
      )
    ).toBeNull();
  });

  it('keeps a newer account note', () => {
    expect(
      resolveClaimedNote(
        { note: 'account', updatedAt: '2026-01-03T00:00:00.000Z' },
        { note: 'device', updatedAt: '2026-01-02T00:00:00.000Z' }
      )
    ).toBe('account');
  });

  it('falls back to the account note, then the device note, without timestamps', () => {
    expect(resolveClaimedNote({ note: 'account' }, { note: 'device' })).toBe('account');
    expect(resolveClaimedNote({ note: null }, { note: 'device' })).toBe('device');
  });
});
