import type { DhikrProgressEntry } from '@/stores/useDhikrStore';

export interface RemoteDhikrFavorite {
  contentId: string;
  createdAt: string;
}

export interface RemoteDhikrProgress {
  contentId: string;
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

export interface FavoriteMergeInput {
  favorites: Record<string, string>;
  pendingAdds: string[];
  pendingDeletes: string[];
  syncedIds: string[];
  remote: RemoteDhikrFavorite[];
}

export interface FavoriteMergeResult {
  favorites: Record<string, string>;
  pendingAdds: string[];
  pendingDeletes: string[];
  syncedIds: string[];
  toUpload: string[];
  toDelete: string[];
}

function iso(value: string): string {
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : value;
}

/**
 * Merge local favorite state with the server snapshot.
 *
 * Deletions win locally until their DELETE succeeds; remote additions are
 * adopted; local-only favorites are queued for upload. A remote copy that is
 * missing but was previously synced is treated as an unfavorite on another
 * device unless it was re-added after that sync.
 */
export function mergeDhikrFavorites(input: FavoriteMergeInput): FavoriteMergeResult {
  const remoteById = new Map(input.remote.map((item) => [item.contentId, iso(item.createdAt)]));
  const pendingAdds = new Set(input.pendingAdds);
  const pendingDeletes = new Set(input.pendingDeletes);
  const synced = new Set(input.syncedIds);
  const favorites: Record<string, string> = { ...input.favorites };

  // A previously synced favorite that is absent remotely was removed on
  // another device. Keep it only when it has been re-added locally.
  for (const contentId of synced) {
    if (!remoteById.has(contentId) && !pendingAdds.has(contentId)) {
      delete favorites[contentId];
    }
  }

  for (const [contentId, createdAt] of remoteById) {
    if (!favorites[contentId] && !pendingDeletes.has(contentId)) {
      favorites[contentId] = createdAt;
    }
  }

  const toDelete = [...pendingDeletes];
  const toUpload = Object.keys(favorites).filter(
    (contentId) => !remoteById.has(contentId) && !pendingDeletes.has(contentId)
  );

  return {
    favorites,
    pendingAdds: toUpload,
    pendingDeletes: toDelete,
    syncedIds: [...remoteById.keys()],
    toUpload,
    toDelete,
  };
}

export interface ProgressMergeInput {
  local: Record<string, DhikrProgressEntry>;
  remote: RemoteDhikrProgress[];
}

export interface ProgressMergeResult {
  progress: Record<string, DhikrProgressEntry>;
  toUpload: RemoteDhikrProgress[];
}

/**
 * Last-write-wins per content. Remote wins ties; only entries that are newer
 * locally (or absent remotely) are queued for upload.
 */
export function mergeDhikrProgress(input: ProgressMergeInput): ProgressMergeResult {
  const progress: Record<string, DhikrProgressEntry> = {};
  const toUpload: RemoteDhikrProgress[] = [];
  const remoteById = new Map(
    input.remote.map((item) => [
      item.contentId,
      {
        contentId: item.contentId,
        positionSec: item.positionSec,
        durationSec: item.durationSec,
        updatedAt: iso(item.updatedAt),
      } satisfies RemoteDhikrProgress,
    ])
  );

  for (const [contentId, localEntry] of Object.entries(input.local)) {
    const localTime = new Date(localEntry.updatedAt).getTime();
    const remoteEntry = remoteById.get(contentId);
    const remoteTime = remoteEntry ? new Date(remoteEntry.updatedAt).getTime() : -Infinity;

    if (!remoteEntry || localTime > remoteTime) {
      const entry = {
        positionSec: localEntry.positionSec,
        durationSec: localEntry.durationSec,
        updatedAt: iso(localEntry.updatedAt),
      };
      progress[contentId] = entry;
      toUpload.push({ contentId, ...entry });
    } else {
      progress[contentId] = {
        positionSec: remoteEntry.positionSec,
        durationSec: remoteEntry.durationSec,
        updatedAt: remoteEntry.updatedAt,
      };
    }
    remoteById.delete(contentId);
  }

  for (const remoteEntry of remoteById.values()) {
    progress[remoteEntry.contentId] = {
      positionSec: remoteEntry.positionSec,
      durationSec: remoteEntry.durationSec,
      updatedAt: remoteEntry.updatedAt,
    };
  }

  return { progress, toUpload };
}
