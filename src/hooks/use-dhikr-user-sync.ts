'use client';

import { useCallback, useEffect, useRef } from 'react';
import { getSession } from 'next-auth/react';
import {
  mergeDhikrFavorites,
  mergeDhikrProgress,
  type RemoteDhikrFavorite,
  type RemoteDhikrProgress,
} from '@/lib/dhikr-user-sync';
import { useDhikrStore } from '@/stores/useDhikrStore';

const SYNC_USER_KEY = 'noor-dhikr-sync-user';
const SYNC_DEBOUNCE_MS = 1_500;

function readSyncUser(): string | null {
  try {
    return window.localStorage.getItem(SYNC_USER_KEY);
  } catch {
    return null;
  }
}

function writeSyncUser(userId: string): void {
  try {
    window.localStorage.setItem(SYNC_USER_KEY, userId);
  } catch {
    // private mode / blocked storage
  }
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin' });
  if (!response.ok) throw new Error(`GET ${url} failed`);
  return (await response.json()) as T;
}

async function postJson(url: string, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error(`POST ${url} failed`);
}

async function deleteUrl(url: string): Promise<void> {
  const response = await fetch(url, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error(`DELETE ${url} failed`);
}

/**
 * Local-first Dhikr favorites/progress sync.
 *
 * Anonymous visitors stay entirely local. Once signed in, this hook reconciles
 * the persisted store with the owner-scoped API:
 * - deletes are sent before additions, so an offline unfavorite cannot be
 *   resurrected by a stale GET;
 * - remote favorites are unioned with local ones;
 * - progress is last-write-wins per content, using ISO timestamps.
 */
export function useDhikrUserSync() {
  const runningRef = useRef(false);
  const applyingRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userIdRef = useRef<string | null>(null);

  const reconcile = useCallback(async () => {
    if (runningRef.current || applyingRef.current) return;
    const currentUserId = userIdRef.current;
    if (!currentUserId) return;

    runningRef.current = true;
    try {
      const state = useDhikrStore.getState();
      const [favoritesResponse, progressResponse] = await Promise.all([
        getJson<{ items: RemoteDhikrFavorite[] }>('/api/dhikr/favorites'),
        getJson<{ items: RemoteDhikrProgress[] }>('/api/dhikr/progress'),
      ]);

      const mergedFavorites = mergeDhikrFavorites({
        favorites: state.favorites,
        pendingAdds: state.pendingFavoriteAdds,
        pendingDeletes: state.pendingFavoriteDeletes,
        syncedIds: state.syncedFavoriteIds,
        remote: favoritesResponse.items,
      });
      const mergedProgress = mergeDhikrProgress({
        local: state.progress,
        remote: progressResponse.items,
      });

      const pendingDeletes = new Set(mergedFavorites.pendingDeletes);
      const pendingAdds = new Set(mergedFavorites.pendingAdds);
      const syncedIds = new Set(mergedFavorites.syncedIds);

      for (const contentId of mergedFavorites.toDelete) {
        try {
          await deleteUrl(
            `/api/dhikr/favorites?contentId=${encodeURIComponent(contentId)}`
          );
          pendingDeletes.delete(contentId);
          syncedIds.delete(contentId);
        } catch {
          // keep pending for the next online pass
        }
      }

      for (const contentId of mergedFavorites.toUpload) {
        try {
          await postJson('/api/dhikr/favorites', { contentId });
          pendingAdds.delete(contentId);
          syncedIds.add(contentId);
        } catch {
          // keep pending for the next online pass
        }
      }

      for (const entry of mergedProgress.toUpload) {
        try {
          await postJson('/api/dhikr/progress', {
            contentId: entry.contentId,
            positionSec: entry.positionSec,
            durationSec: entry.durationSec,
          });
        } catch {
          // the local value stays authoritative and will retry later
        }
      }

      applyingRef.current = true;
      try {
        const latest = useDhikrStore.getState();
        const favoritesUnchanged =
          latest.favorites === state.favorites &&
          latest.pendingFavoriteAdds === state.pendingFavoriteAdds &&
          latest.pendingFavoriteDeletes === state.pendingFavoriteDeletes;
        if (favoritesUnchanged) {
          useDhikrStore.getState().applyFavoriteState({
            favorites: mergedFavorites.favorites,
            pendingFavoriteAdds: [...pendingAdds],
            pendingFavoriteDeletes: [...pendingDeletes],
            syncedFavoriteIds: [...syncedIds],
          });
        }
        if (latest.progress === state.progress) {
          useDhikrStore.getState().applyProgressSnapshot(mergedProgress.progress);
        }
      } finally {
        applyingRef.current = false;
      }
    } catch {
      // Offline or a server hiccup: keep local state and retry later.
    } finally {
      runningRef.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;

    const schedule = () => {
      if (applyingRef.current) return;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => void reconcile(), SYNC_DEBOUNCE_MS);
    };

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

        const previousUser = readSyncUser();
        if (previousUser && previousUser !== userId) {
          useDhikrStore.getState().resetUserData();
        }
        if (previousUser !== userId) writeSyncUser(userId);
        userIdRef.current = userId;

        // Subscribe before the first pull so a favorite toggled while the
        // initial GETs are in flight is not missed.
        unsubscribe = useDhikrStore.subscribe((state, previous) => {
          if (
            state.favorites !== previous.favorites ||
            state.progress !== previous.progress
          ) {
            schedule();
          }
        });

        await reconcile();
        if (cancelled) return;
        // Catch local changes made during the initial reconcile (it
        // deliberately skips applying a snapshot that raced with the user).
        schedule();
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
  }, [reconcile]);
}
