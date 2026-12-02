'use client';

/**
 * Authenticated Quran data sync.
 *
 * The Zustand store remains the offline source of truth. This hook:
 *  1. pulls the account's collections, bookmarks and reading history;
 *  2. uploads local-only rows and pushes local notes;
 *  3. deletes rows removed locally since the last successful sync;
 *  4. pushes the resume position.
 *
 * It deliberately skips anonymous visitors: their data stays local until they
 * sign in, at which point the first reconcile uploads it to the account.
 */
import { useEffect, useRef } from 'react';
import { getSession } from 'next-auth/react';
import { useQuranStore } from '@/stores/useQuranStore';
import {
  bookmarkKey,
  collectionKey,
  diffRemoved,
  latestProgress,
  mergeBookmarks,
  mergeCollections,
  mergeReadVerses,
  pruneRemoteDeletions,
  remoteBookmarkKeys,
  remoteCollectionKeys,
  type LocalSnapshot,
  type RemoteBookmark,
  type RemoteCollection,
  type RemoteProgress,
  type SyncedKeys,
} from '@/lib/quran-sync';
import { chunkReadVerses, missingReadVerses } from '@/lib/read-history-sync';

const SYNC_USER_KEY = 'noor-quran-sync-user';
const CLAIMED_USER_KEY = 'noor-claim-user';
const PENDING_DELETES_KEY = 'noor-quran-pending-deletes';
const SYNCED_KEYS_KEY = 'noor-quran-synced-keys';
// Reading can change lastRead frequently; debounce stays under the 60/min
// progress-write limit even during continuous scrolling.
const SYNC_DEBOUNCE_MS = 1500;

interface PendingDeletes {
  bookmarks: Set<string>;
  collections: Set<string>;
}

function loadPendingDeletes(): PendingDeletes {
  try {
    const raw = localStorage.getItem(PENDING_DELETES_KEY);
    const parsed = raw ? (JSON.parse(raw) as { bookmarks?: unknown; collections?: unknown }) : {};
    return {
      bookmarks: new Set(Array.isArray(parsed.bookmarks) ? parsed.bookmarks : []),
      collections: new Set(Array.isArray(parsed.collections) ? parsed.collections : []),
    };
  } catch {
    return { bookmarks: new Set(), collections: new Set() };
  }
}

function savePendingDeletes(pending: PendingDeletes): void {
  try {
    localStorage.setItem(
      PENDING_DELETES_KEY,
      JSON.stringify({
        bookmarks: [...pending.bookmarks],
        collections: [...pending.collections],
      })
    );
  } catch {
    // Best effort; the in-memory set still retries this session.
  }
}

function snapshot(): LocalSnapshot {
  const state = useQuranStore.getState();
  return { bookmarks: state.bookmarks, collections: state.collections };
}

/** Natural keys that were on the server after the last successful sync. */
function loadSyncedKeys(): SyncedKeys | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SYNCED_KEYS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { bookmarks?: unknown; collections?: unknown };
    return {
      bookmarks: new Set(
        Array.isArray(parsed.bookmarks)
          ? parsed.bookmarks.filter((key): key is string => typeof key === 'string')
          : []
      ),
      collections: new Set(
        Array.isArray(parsed.collections)
          ? parsed.collections.filter((key): key is string => typeof key === 'string')
          : []
      ),
    };
  } catch {
    return null;
  }
}

function saveSyncedKeys(keys: SyncedKeys): void {
  try {
    localStorage.setItem(
      SYNCED_KEYS_KEY,
      JSON.stringify({
        bookmarks: [...keys.bookmarks],
        collections: [...keys.collections],
      })
    );
  } catch {
    // Storage can be unavailable; the in-memory set still works this session.
  }
}

function clearSyncedKeys(): void {
  try {
    localStorage.removeItem(SYNCED_KEYS_KEY);
  } catch {
    // Best effort.
  }
}

function readSyncUser(): string | null {
  try {
    return localStorage.getItem(SYNC_USER_KEY);
  } catch {
    return null;
  }
}

function writeSyncUser(userId: string): void {
  try {
    localStorage.setItem(SYNC_USER_KEY, userId);
  } catch {
    // Storage can be unavailable (private mode); sync still works this session.
  }
}

function readClaimedUser(): string | null {
  try {
    return localStorage.getItem(CLAIMED_USER_KEY);
  } catch {
    return null;
  }
}

function writeClaimedUser(userId: string): void {
  try {
    localStorage.setItem(CLAIMED_USER_KEY, userId);
  } catch {
    // The claim is idempotent; a lost marker only causes a harmless retry.
  }
}

export function useQuranSync(): void {
  const runningRef = useRef(false);
  const applyingRef = useRef(false);
  const userIdRef = useRef<string | null>(null);
  const snapshotRef = useRef<LocalSnapshot | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Deletes that failed (offline) are retried on every reconcile and kept out
  // of the merge so the row is not resurrected locally.
  const pendingDeletesRef = useRef<PendingDeletes>(loadPendingDeletes());
  // Rows the server had after the last successful sync; a row that disappears
  // from this set was deleted on another device.
  const syncedKeysRef = useRef<SyncedKeys | null>(loadSyncedKeys());

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    /** Apply remote state without re-triggering the push subscription. */
    const applyLocal = (fn: () => void) => {
      applyingRef.current = true;
      try {
        fn();
      } finally {
        applyingRef.current = false;
      }
    };

    const reconcile = async () => {
      if (runningRef.current || applyingRef.current) return;
      runningRef.current = true;
      try {
        const userId = userIdRef.current;
        if (!userId || cancelled) return;

        // Never upload another account's local data into this account, and
        // never replay its deletes against this account's rows.
        const deviceUser = readSyncUser();
        if (deviceUser && deviceUser !== userId) {
          applyLocal(() => useQuranStore.getState().resetUserData());
          snapshotRef.current = null;
          pendingDeletesRef.current = { bookmarks: new Set(), collections: new Set() };
          savePendingDeletes(pendingDeletesRef.current);
          syncedKeysRef.current = null;
          clearSyncedKeys();
        }
        if (deviceUser !== userId) writeSyncUser(userId);

        const [collectionsRes, bookmarksRes, progressRes] = await Promise.all([
          fetch('/api/collections', { credentials: 'same-origin' }),
          fetch('/api/bookmarks', { credentials: 'same-origin' }),
          fetch('/api/progress', { credentials: 'same-origin' }),
        ]);
        if (cancelled || !collectionsRes.ok || !bookmarksRes.ok) return;

        const remoteCollections = (await collectionsRes.json()) as RemoteCollection[];
        const remoteBookmarks = (await bookmarksRes.json()) as RemoteBookmark[];
        const remoteProgress = progressRes.ok
          ? ((await progressRes.json()) as RemoteProgress[])
          : [];

        // 0. Drop local copies of rows that another device deleted, unless
        //    this device edited them since the last sync (edit beats delete).
        //    Their keys are remembered so the diff below does not mistake a
        //    remote deletion for a local one (which would send a DELETE).
        const prunedBookmarkKeys = new Set<string>();
        const prunedCollectionKeys = new Set<string>();
        if (syncedKeysRef.current) {
          const before = {
            bookmarks: useQuranStore.getState().bookmarks,
            collections: useQuranStore.getState().collections,
          };
          const pruned = pruneRemoteDeletions(before, syncedKeysRef.current, {
            bookmarks: remoteBookmarks,
            collections: remoteCollections,
          });
          if (pruned.removedBookmarks > 0 || pruned.removedCollections > 0) {
            applyLocal(() => {
              const current = useQuranStore.getState();
              current.setCollections(pruned.collections);
              current.setBookmarks(pruned.bookmarks);
            });
            const keptBookmarkIds = new Set(pruned.bookmarks.map((bookmark) => bookmark.id));
            const keptCollectionIds = new Set(
              pruned.collections.map((collection) => collection.id)
            );
            for (const bookmark of before.bookmarks) {
              if (!keptBookmarkIds.has(bookmark.id)) {
                prunedBookmarkKeys.add(bookmarkKey(bookmark));
              }
            }
            for (const collection of before.collections) {
              if (!keptCollectionIds.has(collection.id)) {
                prunedCollectionKeys.add(collectionKey(collection));
              }
            }
          }
        }

        const state = useQuranStore.getState();
        const previous = snapshotRef.current ?? {
          collections: state.collections,
          bookmarks: state.bookmarks,
        };
        const removed = diffRemoved(previous, {
          collections: state.collections,
          bookmarks: state.bookmarks,
        });
        const removedBookmarks = removed.bookmarks.filter(
          (bookmark) => !prunedBookmarkKeys.has(bookmarkKey(bookmark))
        );
        const removedCollections = removed.collections.filter(
          (collection) => !prunedCollectionKeys.has(collectionKey(collection))
        );

        // 1. Queue local removals, then retry every pending delete (this also
        //    handles deletes that failed during an earlier offline reconcile).
        const pending = pendingDeletesRef.current;
        // The GET above predates the deletes, so rows deleted successfully in
        // this pass must also be filtered out of the merge; otherwise they
        // resurrect locally until the next reconcile.
        const deletedBookmarkKeys = new Set<string>();
        const deletedCollectionKeys = new Set<string>();

        for (const bookmark of removedBookmarks) pending.bookmarks.add(bookmarkKey(bookmark));
        for (const collection of removedCollections) {
          pending.collections.add(collectionKey(collection));
        }

        for (const key of [...pending.bookmarks]) {
          const row = remoteBookmarks.find((remote) => bookmarkKey(remote) === key);
          if (!row) {
            pending.bookmarks.delete(key); // already gone / never synced
            continue;
          }
          const res = await fetch(`/api/bookmarks?id=${encodeURIComponent(row.id)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
          });
          if (res.ok || res.status === 404) {
            pending.bookmarks.delete(key);
            deletedBookmarkKeys.add(key);
          }
        }
        for (const key of [...pending.collections]) {
          const row = remoteCollections.find((remote) => collectionKey(remote) === key);
          if (!row) {
            pending.collections.delete(key);
            continue;
          }
          const res = await fetch(`/api/collections?id=${encodeURIComponent(row.id)}`, {
            method: 'DELETE',
            credentials: 'same-origin',
          });
          if (res.ok || res.status === 404) {
            pending.collections.delete(key);
            deletedCollectionKeys.add(key);
          }
        }
        savePendingDeletes(pending);
        if (cancelled) return;

        // Filter removed rows (successful deletes and still-pending failures)
        // out of the merge.
        const survivingRemoteBookmarks = remoteBookmarks.filter(
          (row) =>
            !pending.bookmarks.has(bookmarkKey(row)) &&
            !deletedBookmarkKeys.has(bookmarkKey(row))
        );
        const survivingRemoteCollections = remoteCollections.filter(
          (row) =>
            !pending.collections.has(collectionKey(row)) &&
            !deletedCollectionKeys.has(collectionKey(row))
        );

        // 2. Merge the server state into local (server ids, notes, history).
        const { collections: mergedCollections, idMap } = mergeCollections(
          state.collections,
          survivingRemoteCollections
        );
        const mergedBookmarks = mergeBookmarks(state.bookmarks, survivingRemoteBookmarks, idMap);
        const mergedReadVerses = mergeReadVerses(state.readVerses, remoteProgress);
        const serverLatest = latestProgress(remoteProgress);

        applyLocal(() => {
          const current = useQuranStore.getState();
          current.setCollections(mergedCollections);
          current.setBookmarks(mergedBookmarks);
          current.setReadVerses(mergedReadVerses);
          if (!current.lastReadSurah && serverLatest) {
            current.setLastRead(serverLatest.surahNumber, serverLatest.ayahNumber);
          }
        });

        // 3. Upload local-only collections, then normalise their ids so
        //    bookmarks can reference the server collection.
        const remoteCollectionNames = new Set(survivingRemoteCollections.map(collectionKey));
        const uploadedCollectionKeys = new Set<string>();
        for (const collection of useQuranStore.getState().collections) {
          if (remoteCollectionNames.has(collectionKey(collection))) continue;
          const res = await fetch('/api/collections', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
              name: collection.name,
              description: collection.description,
              color: collection.color,
            }),
          });
          if (!res.ok) continue;
          const saved = (await res.json()) as RemoteCollection;
          remoteCollectionNames.add(collectionKey(saved));
          uploadedCollectionKeys.add(collectionKey(saved));
          applyLocal(() => {
            const current = useQuranStore.getState();
            current.setCollections(
              current.collections.map((item) =>
                item.id === collection.id
                  ? {
                      ...item,
                      id: saved.id,
                      updatedAt: saved.updatedAt ?? item.updatedAt,
                      dirty: false,
                    }
                  : item
              )
            );
            current.setBookmarks(
              current.bookmarks.map((bookmark) =>
                bookmark.collectionId === collection.id
                  ? { ...bookmark, collectionId: saved.id }
                  : bookmark
              )
            );
          });
        }

        // 4. Upload local-only bookmarks and push local notes. Clearing
        //    `dirty` only after a successful write keeps failed pushes
        //    eligible for upload and safe from remote-deletion pruning.
        const remoteByKey = new Map(
          survivingRemoteBookmarks.map((row) => [bookmarkKey(row), row])
        );
        const uploadedBookmarkKeys = new Set<string>();

        const markClean = (key: string) => {
          applyLocal(() => {
            const current = useQuranStore.getState();
            current.setBookmarks(
              current.bookmarks.map((item) =>
                bookmarkKey(item) === key ? { ...item, dirty: false } : item
              )
            );
          });
        };

        for (const bookmark of useQuranStore.getState().bookmarks) {
          const key = bookmarkKey(bookmark);
          const existing = remoteByKey.get(key);
          if (existing) {
            if ((bookmark.note ?? '') !== (existing.note ?? '')) {
              const res = await fetch(
                `/api/bookmarks?id=${encodeURIComponent(existing.id)}`,
                {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  credentials: 'same-origin',
                  body: JSON.stringify({ note: bookmark.note ?? null }),
                }
              );
              if (res.ok) markClean(key);
            } else if (bookmark.dirty) {
              markClean(key);
            }
            continue;
          }
          const res = await fetch('/api/bookmarks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({
              surahNumber: bookmark.surahNumber,
              ayahNumber: bookmark.ayahNumber,
              ...(bookmark.collectionId ? { collectionId: bookmark.collectionId } : {}),
              ...(bookmark.note ? { note: bookmark.note } : {}),
            }),
          });
          if (res.ok) {
            uploadedBookmarkKeys.add(key);
            markClean(key);
          }
        }

        // 4b. Upload read verses that exist only on this device. The bulk
        // endpoint is idempotent, so a chunk retried after a lost response is
        // harmless; chunks stay under its 500-verse limit.
        if (progressRes.ok) {
          const missing = missingReadVerses(
            useQuranStore.getState().readVerses,
            remoteProgress
          );
          for (const chunk of chunkReadVerses(missing)) {
            const res = await fetch('/api/progress/bulk', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ verses: chunk }),
            });
            if (!res.ok) break;
          }
        }

        // 5. Push the resume position when it differs from the server.
        const current = useQuranStore.getState();
        if (current.lastReadSurah && current.lastReadAyah) {
          const sameAsServer =
            serverLatest &&
            serverLatest.surahNumber === current.lastReadSurah &&
            serverLatest.ayahNumber === current.lastReadAyah;
          if (!sameAsServer) {
            await fetch('/api/progress', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({
                surahNumber: current.lastReadSurah,
                ayahNumber: current.lastReadAyah,
              }),
            });
          }
        }

        if (cancelled) return;

        // Remember what the server now holds so a later reconcile can tell a
        // remote deletion apart from a row that was never uploaded.
        const nextSynced: SyncedKeys = {
          bookmarks: remoteBookmarkKeys(survivingRemoteBookmarks),
          collections: remoteCollectionKeys(survivingRemoteCollections),
        };
        for (const key of uploadedBookmarkKeys) nextSynced.bookmarks.add(key);
        for (const key of uploadedCollectionKeys) nextSynced.collections.add(key);
        syncedKeysRef.current = nextSynced;
        saveSyncedKeys(nextSynced);
        snapshotRef.current = snapshot();
      } catch {
        // Offline or a server hiccup: keep local state and retry on next change.
      } finally {
        runningRef.current = false;
      }
    };

    const schedule = () => {
      if (applyingRef.current) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void reconcile(), SYNC_DEBOUNCE_MS);
    };

    // Retry after an offline period / when the user returns to the tab.
    const onOnline = () => schedule();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') schedule();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);

    void (async () => {
      try {
        const session = await getSession();
        const userId = (session?.user as { id?: string } | undefined)?.id;
        if (!userId || cancelled) return;
        userIdRef.current = userId;

        // Move server-side rows written while this device was signed out onto
        // the account before pulling, so this reconcile sees them. One attempt
        // per account; the endpoint itself is idempotent.
        if (readClaimedUser() !== userId) {
          const claimed = await fetch('/api/claim', {
            method: 'POST',
            credentials: 'same-origin',
          });
          if (claimed.ok) writeClaimedUser(userId);
        }

        await reconcile();
        if (cancelled) return;
        unsubscribe = useQuranStore.subscribe((state, prev) => {
          if (
            state.bookmarks !== prev.bookmarks ||
            state.collections !== prev.collections ||
            state.readVerses !== prev.readVerses ||
            state.lastReadSurah !== prev.lastReadSurah ||
            state.lastReadAyah !== prev.lastReadAyah
          ) {
            schedule();
          }
        });
      } catch {
        // No session endpoint (offline) — stay local.
      }
    })();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubscribe?.();
    };
  }, []);
}
