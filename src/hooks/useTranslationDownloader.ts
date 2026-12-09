'use client';

import { useEffect, useRef, useCallback, useState } from 'react';
import { useQuranStore } from '@/stores/useQuranStore';
import {
  downloadTranslation,
  getCacheSize,
  clearCache,
  isTranslationFullyCached,
  type DownloadProgress,
} from '@/lib/translation-cache';

/**
 * Hook that auto-downloads selected translations in the background.
 * Uses localStorage "fully downloaded" flag for INSTANT skip on refresh.
 * Only actually downloads when a translation is not yet fully cached.
 */
export function useTranslationDownloader() {
  const { settings } = useQuranStore();
  const abortRef = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({});
  const [cacheInfo, setCacheInfo] = useState<{ entries: number; sizeMB: string }>({ entries: 0, sizeMB: '0' });

  // Refresh cache info
  const refreshCacheInfo = useCallback(async () => {
    const info = await getCacheSize();
    setCacheInfo(info);
  }, []);

  // Auto-download selected translations that aren't fully cached yet
  useEffect(() => {
    const translationIds = settings.selectedTranslations;
    if (!translationIds.length) return;

    // Cancel previous downloads
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let cancelled = false;

    const startDownloads = async () => {
      // Refresh cache info
      const info = await getCacheSize();
      setCacheInfo(info);

      for (const tid of translationIds) {
        if (cancelled || controller.signal.aborted) break;

        // ─── INSTANT CHECK: Is this translation already fully cached? ───
        if (isTranslationFullyCached(tid)) {
          setProgress(prev => ({
            ...prev,
            [tid]: {
              translationId: tid,
              total: 114,
              completed: 114,
              failed: 0,
              isDownloading: false,
            },
          }));
          continue; // SKIP — no download needed
        }

        // Not fully cached → download missing surahs. Cancellation and
        // partial failures are expected (the reader retries later); the
        // final progress event already reports `isDownloading: false`.
        try {
          await downloadTranslation(
            tid,
            (p) => {
              setProgress(prev => ({ ...prev, [tid]: p }));
            },
            controller.signal
          );
        } catch {
          // Background download; surfaced by progress state, not thrown.
          if (controller.signal.aborted) break;
        }
      }
      // Refresh cache info after all downloads
      await refreshCacheInfo();
    };

    startDownloads();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [settings.selectedTranslations, refreshCacheInfo]);

  // Get progress for a specific translation
  const getProgress = useCallback(
    (tid: string): DownloadProgress | null => progress[tid] || null,
    [progress]
  );

  // Manually trigger a download for a specific translation
  const downloadNow = useCallback(async (tid: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await downloadTranslation(
        tid,
        (p) => setProgress(prev => ({ ...prev, [tid]: p })),
        controller.signal
      );
    } catch {
      // Cancellation / partial failure: progress state carries the outcome.
    }
    await refreshCacheInfo();
  }, [refreshCacheInfo]);

  // Clear all cached data
  const clearAll = useCallback(async () => {
    await clearCache();
    setProgress({});
    await refreshCacheInfo();
  }, [refreshCacheInfo]);

  return {
    progress,
    cacheInfo,
    getProgress,
    downloadNow,
    clearAll,
    refreshCacheInfo,
  };
}