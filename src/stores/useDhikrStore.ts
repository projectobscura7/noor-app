'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { DhikrRepeatMode } from '@/lib/dhikr-config';

export interface DhikrProgressEntry {
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

export interface DhikrPlaybackSettings {
  rate: number;
  repeatMode: DhikrRepeatMode;
  autoplayNext: boolean;
}

interface DhikrState {
  /** contentId -> ISO timestamp added. */
  favorites: Record<string, string>;
  /** contentId -> last known local position. */
  progress: Record<string, DhikrProgressEntry>;
  /** Favorites added locally that still need to be sent to the server. */
  pendingFavoriteAdds: string[];
  /** Favorites removed locally that still need a server delete. */
  pendingFavoriteDeletes: string[];
  /** Favorites known to exist on the server after the last sync. */
  syncedFavoriteIds: string[];
  settings: DhikrPlaybackSettings;

  toggleFavorite: (contentId: string) => void;
  isFavorite: (contentId: string) => boolean;
  setProgress: (contentId: string, positionSec: number, durationSec: number) => void;
  clearProgress: (contentId: string) => void;
  updatePlaybackSettings: (partial: Partial<DhikrPlaybackSettings>) => void;
  applyFavoriteState: (state: {
    favorites: Record<string, string>;
    pendingFavoriteAdds: string[];
    pendingFavoriteDeletes: string[];
    syncedFavoriteIds: string[];
  }) => void;
  applyProgressSnapshot: (progress: Record<string, DhikrProgressEntry>) => void;
  resetUserData: () => void;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function progressValue(
  positionSec: number,
  durationSec: number
): Pick<DhikrProgressEntry, 'positionSec' | 'durationSec'> {
  const duration = Math.max(0, Math.floor(durationSec));
  const position = Math.max(0, Math.floor(positionSec));
  return {
    positionSec: duration > 0 ? Math.min(position, duration) : position,
    durationSec: duration,
  };
}

export const useDhikrStore = create<DhikrState>()(
  persist(
    (set, get) => ({
      favorites: {},
      progress: {},
      pendingFavoriteAdds: [],
      pendingFavoriteDeletes: [],
      syncedFavoriteIds: [],
      settings: {
        rate: 1,
        repeatMode: 'off',
        autoplayNext: true,
      },

      toggleFavorite: (contentId) => {
        const state = get();
        const isFavorite = Boolean(state.favorites[contentId]);

        if (isFavorite) {
          const nextFavorites = { ...state.favorites };
          delete nextFavorites[contentId];
          set({
            favorites: nextFavorites,
            pendingFavoriteAdds: state.pendingFavoriteAdds.filter((id) => id !== contentId),
            pendingFavoriteDeletes: unique([
              ...state.pendingFavoriteDeletes,
              contentId,
            ]),
          });
          return;
        }

        set({
          favorites: { ...state.favorites, [contentId]: new Date().toISOString() },
          pendingFavoriteAdds: unique([...state.pendingFavoriteAdds, contentId]),
          pendingFavoriteDeletes: state.pendingFavoriteDeletes.filter(
            (id) => id !== contentId
          ),
        });
      },

      isFavorite: (contentId) => Boolean(get().favorites[contentId]),

      setProgress: (contentId, positionSec, durationSec) => {
        const value = progressValue(positionSec, durationSec);
        set((state) => ({
          progress: {
            ...state.progress,
            [contentId]: {
              ...value,
              updatedAt: new Date().toISOString(),
            },
          },
        }));
      },

      clearProgress: (contentId) =>
        set((state) => {
          const progress = { ...state.progress };
          delete progress[contentId];
          return { progress };
        }),

      updatePlaybackSettings: (partial) =>
        set((state) => ({
          settings: { ...state.settings, ...partial },
        })),

      applyFavoriteState: (next) => set(next),

      applyProgressSnapshot: (progress) => set({ progress }),

      resetUserData: () =>
        set({
          favorites: {},
          progress: {},
          pendingFavoriteAdds: [],
          pendingFavoriteDeletes: [],
          syncedFavoriteIds: [],
        }),
    }),
    {
      name: 'noor-dhikr-user',
      version: 1,
      partialize: (state) => ({
        favorites: state.favorites,
        progress: state.progress,
        pendingFavoriteAdds: state.pendingFavoriteAdds,
        pendingFavoriteDeletes: state.pendingFavoriteDeletes,
        syncedFavoriteIds: state.syncedFavoriteIds,
        settings: state.settings,
      }),
    }
  )
);
