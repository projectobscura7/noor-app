'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  Download, Trash2, Check, X, HardDrive, Loader2, WifiOff,
  Search, Languages, Headphones, Sparkles, ArrowDownToLine, ArrowLeft,
  CircleCheck, Volume2, BookOpen
} from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Separator } from '@/components/ui/separator';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { useQuranStore } from '@/stores/useQuranStore';
import { surahs, translationOptions, getLangFlag, getSurahByNumber } from '@/data/surahs';
import { useReciters } from '@/hooks/useReciters';
import { ReciterPicker } from '@/components/quran/ReciterPicker';
import {
  isTranslationFullyCached, downloadTranslation, deleteTranslation,
  getCacheSize, clearCache, type DownloadProgress,
} from '@/lib/translation-cache';
import {
  getCachedSurahs, getAudioCacheSizeMB,
  downloadSurahAudio, downloadFullSurahAudio, downloadFullQuranAudio,
  deleteSurahAudio, deleteAllAudio, estimateSurahSizeMB, estimateFullQuranSizeMB,
  getReciterBitrate, AudioStorageError, type AudioDownloadProgress,
} from '@/lib/audio-cache';
import { AudioNotDownloadableError, DownloadIncompleteError } from '@/lib/download-errors';

// ─── Language family groupings ──────────────────────────────────────
const LANGUAGE_FAMILIES: Record<string, string[]> = {
  'English': ['English'],
  'South Caucasian': ['Azerbaijani'],
  'Asian': ['Urdu', 'Turkish', 'Malay', 'Indonesian', 'Bengali', 'Hindi'],
  'European': ['French', 'Spanish', 'German', 'Italian', 'Russian', 'Swedish'],
  'African': ['Amharic', 'Hausa'],
};

// ─── Animation variants ─────────────────────────────────────────────
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.03 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: 'easeOut' as const } },
  exit: { opacity: 0, y: -4, transition: { duration: 0.15 } },
};

/** Human-readable ETA. Units are language-neutral (m:ss / h m). */
function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
  }
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

export default function DownloadCenter() {
  const t = useT();
  // ─── Store ────────────────────────────────────────────────────────
  const { settings, updateSettings, setCurrentView } = useQuranStore();
  const { reciters } = useReciters();

  // ─── Core state ───────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<'translations' | 'arabic' | 'audio'>('translations');
  const [searchQuery, setSearchQuery] = useState('');

  // ─── Translation state ────────────────────────────────────────────
  const [cachedTranslations, setCachedTranslations] = useState<Set<string>>(new Set());
  const [translationProgress, setTranslationProgress] = useState<Record<string, DownloadProgress>>({});
  const [translationCacheMB, setTranslationCacheMB] = useState('0');
  const [translationCacheEntries, setTranslationCacheEntries] = useState(0);
  const [previewTranslation, setPreviewTranslation] = useState<{ id: string; name: string; language: string } | null>(null);
  const [previewText, setPreviewText] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);

  // ─── Audio state ──────────────────────────────────────────────────
  const [selectedReciterLocal, setSelectedReciterLocal] = useState(settings.selectedReciter);
  const [cachedSurahs, setCachedSurahs] = useState<number[]>([]);
  const [audioCacheMB, setAudioCacheMB] = useState(0);
  const [audioProgress, setAudioProgress] = useState<AudioDownloadProgress | null>(null);
  const [singleSurahProgress, setSingleSurahProgress] = useState<Record<number, AudioDownloadProgress>>({});
  const [audioSpeedBps, setAudioSpeedBps] = useState(0);
  const [audioEtaSeconds, setAudioEtaSeconds] = useState<number | null>(null);
  /** Throughput sampling for the full-Quran progress line. */
  const fullRunRef = useRef<{
    startedAt: number;
    baselineAyahs: number;
    lastAt: number;
    lastBytes: number;
  } | null>(null);

  // ─── Arabic text state ──────────────────────────────────────────
  const ARABIC_EDITION = 'quran-uthmani';
  const [arabicCached, setArabicCached] = useState(false);
  const [arabicProgress, setArabicProgress] = useState<DownloadProgress | null>(null);
  const arabicAbortRef = useRef<AbortController | null>(null);

  // ─── Abort controllers ────────────────────────────────────────────
  const translationAbortRef = useRef<AbortController | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);
  const singleSurahAbortRef = useRef<AbortController | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewRequestIdRef = useRef(0);

  // Adopt a reciter change from the store (ReciterPicker) and stop any
  // in-flight transfer for the previous reciter — otherwise the progress
  // panel would show one reciter's download under another reciter's name.
  useEffect(() => {
    if (settings.selectedReciter === selectedReciterLocal) return;
    audioAbortRef.current?.abort();
    singleSurahAbortRef.current?.abort();
    setAudioProgress(null);
    setSingleSurahProgress({});
    setAudioSpeedBps(0);
    setAudioEtaSeconds(null);
    fullRunRef.current = null;
    setSelectedReciterLocal(settings.selectedReciter);
  }, [settings.selectedReciter, selectedReciterLocal]);

  // ─── Refresh translation cache info ───────────────────────────────
  const refreshTranslationCache = useCallback(async () => {
    const cached = new Set<string>();
    for (const t of translationOptions) {
      if (isTranslationFullyCached(t.id)) cached.add(t.id);
    }
    setCachedTranslations(cached);
    const size = await getCacheSize();
    setTranslationCacheMB(size.sizeMB);
    setTranslationCacheEntries(size.entries);
  }, []);

  // ─── Refresh audio cache info ─────────────────────────────────────
  const refreshAudioCache = useCallback(async (reciterId: string) => {
    const [surahs_list, sizeMB] = await Promise.all([
      getCachedSurahs(reciterId),
      getAudioCacheSizeMB(reciterId),
    ]);
    setCachedSurahs(surahs_list);
    setAudioCacheMB(sizeMB);
    return surahs_list;
  }, []);

  // ─── Storage preflight ────────────────────────────────────────────
  /**
   * A full Quran is ~820 MB. Blocking a download that cannot fit avoids
   * burning minutes of bandwidth just to hit QuotaExceededError at the end
   * (which is also what makes a retry loop pointless when storage is full).
   */
  const ensureStorageFor = useCallback(async (neededMB: number): Promise<boolean> => {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota && typeof estimate.usage === 'number' && estimate.quota > 0) {
        const freeMB = (estimate.quota - estimate.usage) / (1024 * 1024);
        // Bitrate/size estimates are rough upper bounds (the archive mirror
        // sometimes serves a lower bitrate). Only refuse when the space is
        // clearly insufficient; a genuine quota error is reported separately.
        if (freeMB < neededMB * 0.5) {
          toast.error(t('quran.downloadCenterView.storageFull'), {
            description: `${Math.round(freeMB)} MB / ${Math.round(neededMB)} MB`,
          });
          return false;
        }
      }
    } catch {
      // Storage estimates are best-effort; never block on an estimate error.
    }
    return true;
  }, [t]);

  // ─── Refresh Arabic text cache info ─────────────────────────────
  const refreshArabicCache = useCallback(() => {
    setArabicCached(isTranslationFullyCached(ARABIC_EDITION));
  }, []);

  // ─── Initial load ─────────────────────────────────────────────────
  useEffect(() => {
    refreshTranslationCache();
    refreshAudioCache(selectedReciterLocal);
    refreshArabicCache();
  }, [refreshTranslationCache, refreshAudioCache, selectedReciterLocal, refreshArabicCache]);

  // ─── Cleanup on unmount ───────────────────────────────────────────
  useEffect(() => {
    return () => {
      translationAbortRef.current?.abort();
      audioAbortRef.current?.abort();
      singleSurahAbortRef.current?.abort();
      arabicAbortRef.current?.abort();
      previewAbortRef.current?.abort();
      previewRequestIdRef.current++;
    };
  }, []);

  // ─── Computed values ──────────────────────────────────────────────
  /** Cache size plus bytes already written by the in-flight download. */
  const displayedAudioMB = useMemo(() => {
    const live = audioProgress?.isDownloading
      ? audioProgress.bytesDownloaded / (1024 * 1024)
      : 0;
    return Number((audioCacheMB + live).toFixed(1));
  }, [audioCacheMB, audioProgress]);

  const totalStorageMB = useMemo(() => {
    return (parseFloat(translationCacheMB) + displayedAudioMB).toFixed(1);
  }, [translationCacheMB, displayedAudioMB]);

  const allCachedSurahCount = cachedTranslations.size;

  // ─── Grouped translations with search ─────────────────────────────
  const groupedTranslations = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    const groups: Record<string, typeof translationOptions> = {};
    const familyOrder = ['English', 'South Caucasian', 'Asian', 'European', 'African'];

    for (const family of familyOrder) {
      const langs = LANGUAGE_FAMILIES[family] || [];
      const matches = translationOptions.filter(t => {
        if (!langs.includes(t.language)) return false;
        if (query) {
          return (
            t.name.toLowerCase().includes(query) ||
            t.language.toLowerCase().includes(query) ||
            (t.author && t.author.toLowerCase().includes(query)) ||
            t.id.toLowerCase().includes(query)
          );
        }
        return true;
      });
      if (matches.length > 0) {
        groups[family] = matches;
      }
    }
    return groups;
  }, [searchQuery]);

  const familyGroupNames: Record<string, { label: string; emoji: string }> = {
    'English': { label: t('quran.downloadCenterView.englishTranslations'), emoji: '🇬🇧' },
    'South Caucasian': { label: t('quran.downloadCenterView.southCaucasian'), emoji: '🏔️' },
    'Asian': { label: t('quran.downloadCenterView.asianLanguages'), emoji: '🌏' },
    'European': { label: t('quran.downloadCenterView.europeanLanguages'), emoji: '🌍' },
    'African': { label: t('quran.downloadCenterView.africanLanguages'), emoji: '🌍' },
  };

  // ─── Active translations (from store) ─────────────────────────────
  const activeTranslations = useMemo(() => {
    return settings.selectedTranslations
      .map(tid => translationOptions.find(t => t.id === tid))
      .filter(Boolean) as typeof translationOptions;
  }, [settings.selectedTranslations]);

  const selectedReciter = useMemo(() => {
    return reciters.find(r => r.id === selectedReciterLocal) ?? reciters[0];
  }, [selectedReciterLocal, reciters]);

  /** Bitrate used for size/ETA estimates (CDN quality or everyayah folder). */
  const selectedBitrate = useMemo(() => getReciterBitrate(selectedReciter), [selectedReciter]);

  const allSurahsCached = cachedSurahs.length === 114;

  /**
   * Surahs that are complete right now: the last refresh plus, while a full
   * download runs, the live completed list from the downloader. This is what
   * makes the list tick over surah by surah instead of updating only at the
   * very end.
   */
  const liveCachedSurahNumbers = useMemo(() => {
    const set = new Set(cachedSurahs);
    if (
      audioProgress?.isDownloading &&
      audioProgress.reciterId === selectedReciterLocal
    ) {
      for (const n of audioProgress.completedSurahNumbers ?? []) set.add(n);
    }
    return set;
  }, [cachedSurahs, audioProgress, selectedReciterLocal]);

  // ─── Handlers ─────────────────────────────────────────────────────
  const handleDownloadTranslation = useCallback(async (tid: string) => {
    if (translationProgress[tid]?.isDownloading) return;
    translationAbortRef.current?.abort();
    const controller = new AbortController();
    translationAbortRef.current = controller;
    setTranslationProgress(prev => ({
      ...prev,
      [tid]: {
        translationId: tid,
        total: 114,
        completed: 0,
        failed: 0,
        isDownloading: true,
      },
    }));
    try {
      await downloadTranslation(tid, (progress) => {
        setTranslationProgress(prev => ({ ...prev, [tid]: progress }));
      }, controller.signal);
      toast.success(t('quran.downloadCenterView.translationDownloaded'));
      await refreshTranslationCache();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.downloadCancelled'));
      } else if (err instanceof DownloadIncompleteError) {
        toast.error(
          t('quran.downloadCenterView.translationIncomplete', {
            completed: err.completed,
            total: err.total,
          })
        );
        await refreshTranslationCache();
      } else {
        toast.error(t('quran.downloadCenterView.downloadFailed'));
      }
    } finally {
      setTranslationProgress(prev => {
        const current = prev[tid];
        if (current) {
          return { ...prev, [tid]: { ...current, isDownloading: false } };
        }
        return prev;
      });
    }
  }, [translationProgress, refreshTranslationCache, t]);

  const handleCancelTranslation = useCallback(() => {
    translationAbortRef.current?.abort();
  }, []);

  const handleDeleteTranslation = useCallback(async (tid: string) => {
    await deleteTranslation(tid);
    setTranslationProgress(prev => {
      const next = { ...prev };
      delete next[tid];
      return next;
    });
    toast.success(t('quran.downloadCenterView.translationCacheDeleted'));
    await refreshTranslationCache();
  }, [refreshTranslationCache, t]);

  const handleApplyTranslation = useCallback((tid: string) => {
    if (settings.selectedTranslations.includes(tid)) return;
    if (settings.selectedTranslations.length >= 5) {
      toast.error(t('quran.downloadCenterView.max5Active'));
      return;
    }
    updateSettings({
      selectedTranslations: [...settings.selectedTranslations, tid],
    });
    toast.success(t('quran.downloadCenterView.translationApplied'));
  }, [settings.selectedTranslations, updateSettings, t]);

  const handleRemoveTranslation = useCallback((tid: string) => {
    updateSettings({
      selectedTranslations: settings.selectedTranslations.filter(t => t !== tid),
    });
    toast.info(t('quran.downloadCenterView.translationRemoved'));
  }, [settings.selectedTranslations, updateSettings, t]);

  const handlePreviewTranslation = useCallback(async (tid: string) => {
    const opt = translationOptions.find(t => t.id === tid);
    if (!opt) return;
    // Abort the previous preview so a slow response cannot overwrite the
    // preview the user just opened.
    previewAbortRef.current?.abort();
    const controller = new AbortController();
    previewAbortRef.current = controller;
    const requestId = ++previewRequestIdRef.current;

    setPreviewTranslation({ id: tid, name: opt.name, language: opt.language });
    setPreviewText('');
    setPreviewLoading(true);
    try {
      // Go through the server proxy (cached, allowlisted) instead of the
      // upstream API directly.
      const res = await fetch(
        `/api/quran/surah?path=${encodeURIComponent(`surah/1/${tid}`)}`,
        { signal: controller.signal }
      );
      const json = await res.json();
      if (requestId !== previewRequestIdRef.current) return;
      if (json.code === 200 && json.data?.ayahs) {
        setPreviewText(
          json.data.ayahs.map((a: { numberInSurah: number; text: string }) => `${a.numberInSurah}. ${a.text}`).join('\n')
        );
      } else {
        setPreviewText(t('quran.downloadCenterView.couldNotLoadPreview'));
      }
    } catch {
      if (requestId !== previewRequestIdRef.current || controller.signal.aborted) return;
      setPreviewText(t('quran.downloadCenterView.failedToLoadPreview'));
    } finally {
      if (requestId === previewRequestIdRef.current) setPreviewLoading(false);
    }
  }, [t]);

  // ─── Audio handlers ───────────────────────────────────────────────
  const handleDownloadFullQuran = useCallback(async () => {
    if (audioProgress?.isDownloading) return;
    if (selectedReciter.surahUrl) {
      toast.info(t('quran.downloadCenterView.streamingOnly'));
      return;
    }
    const neededMB = Math.max(
      0,
      estimateFullQuranSizeMB(selectedBitrate) - audioCacheMB
    );
    if (!(await ensureStorageFor(neededMB))) return;

    audioAbortRef.current?.abort();
    const controller = new AbortController();
    audioAbortRef.current = controller;
    fullRunRef.current = null;
    setAudioSpeedBps(0);
    setAudioEtaSeconds(null);
    setAudioProgress({
      reciterId: selectedReciterLocal,
      totalAyahs: 6236,
      completedAyahs: 0,
      failedAyahs: 0,
      currentSurah: 1,
      totalSurahs: 114,
      completedSurahs: 0,
      completedSurahNumbers: [],
      isDownloading: true,
      bytesDownloaded: 0,
    });
    try {
      await downloadFullQuranAudio(selectedReciterLocal, (progress) => {
        // Sample throughput/ETA about once a second (progress ticks at 250ms).
        const now = Date.now();
        const run = fullRunRef.current;
        if (!run) {
          fullRunRef.current = {
            startedAt: now,
            baselineAyahs: progress.completedAyahs,
            lastAt: now,
            lastBytes: progress.bytesDownloaded,
          };
        } else if (now - run.lastAt >= 1000) {
          const seconds = (now - run.lastAt) / 1000;
          const bytesPerSecond = (progress.bytesDownloaded - run.lastBytes) / seconds;
          setAudioSpeedBps(bytesPerSecond > 0 ? bytesPerSecond : 0);
          run.lastAt = now;
          run.lastBytes = progress.bytesDownloaded;

          const elapsed = (now - run.startedAt) / 1000;
          const doneThisRun = progress.completedAyahs - run.baselineAyahs;
          if (elapsed > 2 && doneThisRun > 0) {
            const rate = doneThisRun / elapsed;
            const remaining = progress.totalAyahs - progress.completedAyahs;
            setAudioEtaSeconds(rate > 0 ? Math.round(remaining / rate) : null);
          }
        }
        setAudioProgress(progress);
      }, controller.signal);

      // Trust the cache, not the progress counters: only success means 114/114.
      const cached = await refreshAudioCache(selectedReciterLocal);
      if (cached.length === 114) {
        toast.success(t('quran.downloadCenterView.fullQuranDownloaded'));
      } else {
        toast.error(
          t('quran.downloadCenterView.audioSourceIncomplete', { cached: cached.length })
        );
      }
    } catch (err: unknown) {
      if (err instanceof AudioStorageError) {
        toast.error(t('quran.downloadCenterView.storageFull'));
      } else if (err instanceof AudioNotDownloadableError) {
        toast.info(t('quran.downloadCenterView.streamingOnly'));
      } else if (err instanceof DownloadIncompleteError) {
        await refreshAudioCache(selectedReciterLocal);
        toast.error(
          t('quran.downloadCenterView.audioSourceIncomplete', { cached: err.completed })
        );
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.audioDownloadCancelled'));
      } else {
        toast.error(t('quran.downloadCenterView.audioDownloadFailed'));
      }
    } finally {
      setAudioProgress(prev => prev ? { ...prev, isDownloading: false } : null);
      setAudioEtaSeconds(null);
    }
  }, [audioProgress, audioCacheMB, selectedBitrate, selectedReciterLocal, selectedReciter.surahUrl, ensureStorageFor, refreshAudioCache, t]);

  const handleCancelFullQuran = useCallback(() => {
    audioAbortRef.current?.abort();
  }, []);

  const handleDeleteAllAudio = useCallback(async () => {
    await deleteAllAudio(selectedReciterLocal);
    setAudioProgress(null);
    toast.success(t('quran.downloadCenterView.allAudioCacheDeleted'));
    await refreshAudioCache(selectedReciterLocal);
  }, [selectedReciterLocal, refreshAudioCache, t]);

  const handleDownloadSingleSurah = useCallback(async (surahNumber: number) => {
    if (singleSurahProgress[surahNumber]?.isDownloading) return;
    const streamingReciter = !!selectedReciter.surahUrl;
    // Full-surah reciters download one MP3 whose size is only known once the
    // response headers arrive; the quota error handles exhaustion.
    if (!streamingReciter && !(await ensureStorageFor(estimateSurahSizeMB(surahNumber, selectedBitrate)))) {
      return;
    }
    singleSurahAbortRef.current?.abort();
    const controller = new AbortController();
    singleSurahAbortRef.current = controller;
    setSingleSurahProgress(prev => ({
      ...prev,
      [surahNumber]: {
        reciterId: selectedReciterLocal,
        totalAyahs: streamingReciter ? 1 : getSurahByNumber(surahNumber)?.numberOfAyahs ?? 1,
        completedAyahs: 0,
        failedAyahs: 0,
        currentSurah: surahNumber,
        totalSurahs: 1,
        completedSurahs: 0,
        isDownloading: true,
        bytesDownloaded: 0,
        percent: streamingReciter ? 0 : undefined,
      },
    }));
    try {
      const download = streamingReciter ? downloadFullSurahAudio : downloadSurahAudio;
      await download(surahNumber, selectedReciterLocal, (progress) => {
        setSingleSurahProgress(prev => ({ ...prev, [surahNumber]: progress }));
      }, controller.signal);
      toast.success(t('quran.downloadCenterView.surahDownloaded', { name: getSurahByNumber(surahNumber)?.englishName ?? '' }));
      await refreshAudioCache(selectedReciterLocal);
    } catch (err: unknown) {
      if (err instanceof AudioStorageError) {
        toast.error(t('quran.downloadCenterView.storageFull'));
      } else if (err instanceof AudioNotDownloadableError) {
        toast.info(t('quran.downloadCenterView.streamingOnly'));
      } else if (err instanceof DownloadIncompleteError) {
        await refreshAudioCache(selectedReciterLocal);
        if (streamingReciter) {
          toast.error(t('quran.downloadCenterView.downloadFailed'));
        } else {
          toast.error(
            t('quran.downloadCenterView.audioSurahIncomplete', {
              cached: err.completed,
              total: err.total,
            })
          );
        }
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.downloadCancelled'));
      } else {
        toast.error(t('quran.downloadCenterView.downloadFailed'));
      }
    } finally {
      setSingleSurahProgress(prev => {
        const current = prev[surahNumber];
        if (current) {
          return { ...prev, [surahNumber]: { ...current, isDownloading: false } };
        }
        return prev;
      });
    }
  }, [singleSurahProgress, selectedReciterLocal, selectedReciter.surahUrl, selectedBitrate, ensureStorageFor, refreshAudioCache, t]);

  const handleDeleteSingleSurah = useCallback(async (surahNumber: number) => {
    await deleteSurahAudio(selectedReciterLocal, surahNumber);
    setSingleSurahProgress(prev => {
      const next = { ...prev };
      delete next[surahNumber];
      return next;
    });
    toast.success(t('quran.downloadCenterView.surahAudioDeleted'));
    await refreshAudioCache(selectedReciterLocal);
  }, [selectedReciterLocal, refreshAudioCache, t]);

  const handleClearAllTranslationCache = useCallback(async () => {
    await clearCache();
    setTranslationProgress({});
    toast.success(t('quran.downloadCenterView.allTranslationCacheCleared'));
    await refreshTranslationCache();
    refreshArabicCache();
  }, [refreshTranslationCache, refreshArabicCache, t]);

  // ─── Arabic text handlers ─────────────────────────────────────────
  const handleDownloadArabic = useCallback(async () => {
    if (arabicProgress?.isDownloading) return;
    arabicAbortRef.current?.abort();
    const controller = new AbortController();
    arabicAbortRef.current = controller;
    setArabicProgress({
      translationId: ARABIC_EDITION,
      total: 114,
      completed: 0,
      failed: 0,
      isDownloading: true,
    });
    try {
      await downloadTranslation(ARABIC_EDITION, (progress) => {
        setArabicProgress(progress);
      }, controller.signal);
      toast.success(t('quran.downloadCenterView.arabicDownloaded'));
      await refreshArabicCache();
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.downloadCancelled'));
      } else if (err instanceof DownloadIncompleteError) {
        toast.error(
          t('quran.downloadCenterView.translationIncomplete', {
            completed: err.completed,
            total: err.total,
          })
        );
        await refreshTranslationCache();
      } else {
        toast.error(t('quran.downloadCenterView.downloadFailed'));
      }
    } finally {
      setArabicProgress(prev => prev ? { ...prev, isDownloading: false } : null);
    }
  }, [arabicProgress, refreshArabicCache, refreshTranslationCache, t]);

  const handleCancelArabic = useCallback(() => {
    arabicAbortRef.current?.abort();
  }, []);

  const handleDeleteArabic = useCallback(async () => {
    await deleteTranslation(ARABIC_EDITION);
    setArabicProgress(null);
    toast.success(t('quran.downloadCenterView.arabicCacheDeleted'));
    await refreshArabicCache();
  }, [refreshArabicCache, t]);

  // ══════════════════════════════════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════════════════════════════════

  return (
    <div className="h-full overflow-y-auto" data-download-center>
      {/* ─── Header ──────────────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 pt-4 pb-2 sm:px-6">
        <div className="flex items-center gap-3 mb-1">
          <button
            onClick={() => setCurrentView('surah-list')}
            className="w-8 h-8 rounded-lg bg-muted/60 hover:bg-muted flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
            aria-label={t('common.back')}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-600/10">
            <ArrowDownToLine className="w-5 h-5 text-emerald-600" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">{t('quran.downloadCenterView.title')}</h1>
            <p className="text-xs text-muted-foreground">{t('quran.downloadCenterView.subtitle')}</p>
          </div>
        </div>
      </div>

      {/* ─── Storage Overview ────────────────────────────────────── */}
      <div className="flex-shrink-0 px-4 pb-3 sm:px-6">
        <Card className="rounded-xl border-border bg-card p-4">
          <div className="flex items-center gap-3 mb-3">
            <HardDrive className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <span className="text-sm font-medium text-foreground">{t('quran.downloadCenterView.storage')}</span>
            <span className="ml-auto text-sm font-semibold text-foreground">
              {t('quran.downloadCenterView.mbUsed', { size: totalStorageMB })}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-muted/60 overflow-hidden mb-2">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, parseFloat(totalStorageMB) / 5)}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <BookOpen className="w-3 h-3" />
              {t('quran.downloadCenterView.mbTranslations', { size: translationCacheMB })}
            </span>
            <span className="flex items-center gap-1">
              <Volume2 className="w-3 h-3" />
              {t('quran.downloadCenterView.mbAudio', { size: displayedAudioMB })}
            </span>
            <span className="ml-auto">
              {t('quran.downloadCenterView.translationsCount', {
                cached: allCachedSurahCount,
                total: translationOptions.length,
                surahs: liveCachedSurahNumbers.size,
              })}
            </span>
          </div>
        </Card>
      </div>

      {/* ─── Tabs ────────────────────────────────────────────────── */}
      <div className="px-4 sm:px-6">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'translations' | 'arabic' | 'audio')}
        >
          <TabsList className="w-full sticky top-0 z-10 rounded-xl bg-muted/90 backdrop-blur-md h-11 p-1">
            <TabsTrigger
              value="translations"
              className="flex-1 gap-2 rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm transition-all"
            >
              <Languages className="w-4 h-4" />
              <span className="hidden sm:inline">{t('quran.downloadCenterView.translationsTab')}</span>
              <span className="sm:hidden">📖</span>
            </TabsTrigger>
            <TabsTrigger
              value="arabic"
              className="flex-1 gap-2 rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm transition-all"
            >
              <BookOpen className="w-4 h-4" />
              <span className="hidden sm:inline">{t('quran.downloadCenterView.arabicTextTab')}</span>
              <span className="sm:hidden">العربية</span>
            </TabsTrigger>
            <TabsTrigger
              value="audio"
              className="flex-1 gap-2 rounded-lg text-sm font-medium data-[state=active]:bg-card data-[state=active]:shadow-sm transition-all"
            >
              <Headphones className="w-4 h-4" />
              <span className="hidden sm:inline">{t('quran.downloadCenterView.audioRecitationsTab')}</span>
              <span className="sm:hidden">🎧</span>
            </TabsTrigger>
          </TabsList>

          {/* ════════════════════════════════════════════════════════ */}
          {/* TAB 1: TRANSLATIONS                                     */}
          {/* ════════════════════════════════════════════════════════ */}
          <TabsContent value="translations" className="mt-3">
            <div className="pe-1">
              <div className="space-y-4 pb-8">
                {/* ── Active Translations ─────────────────────────── */}
                {activeTranslations.length > 0 && (
                  <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="text-sm font-semibold text-foreground flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
                        {t('quran.downloadCenterView.activeTranslations')}
                        <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                          {activeTranslations.length}/5
                        </Badge>
                      </h2>
                      <span className="text-[10px] text-muted-foreground">{t('quran.downloadCenterView.shownInReader')}</span>
                    </div>
                    <div className="grid gap-2">
                      <AnimatePresence mode="popLayout">
                        {activeTranslations.map((tItem) => {
                          const isCached = cachedTranslations.has(tItem.id);
                          const prog = translationProgress[tItem.id];
                          const isDownloading = prog?.isDownloading ?? false;
                          const progressPct = prog
                            ? Math.round((prog.completed / prog.total) * 100)
                            : 0;

                          return (
                            <motion.div
                              key={tItem.id}
                              layout
                              initial={{ opacity: 0, scale: 0.97 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.95, x: -20 }}
                              transition={{ duration: 0.2 }}
                            >
                              <Card className="rounded-xl border border-border bg-card p-3">
                                <div className="flex items-center gap-3">
                                  <span className="text-lg flex-shrink-0">{getLangFlag(tItem.language)}</span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-foreground truncate">{tItem.name}</p>
                                    <p className="text-xs text-muted-foreground truncate">{tItem.language}{tItem.author ? ` · ${tItem.author}` : ''}</p>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    {isDownloading ? (
                                      <Badge variant="secondary" className="text-[10px] gap-1 text-amber-600 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800">
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                        {progressPct}%
                                      </Badge>
                                    ) : isCached ? (
                                      <Badge variant="secondary" className="text-[10px] gap-1 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800">
                                        <CircleCheck className="w-3 h-3" />
                                        {t('quran.downloadCenterView.downloaded')}
                                      </Badge>
                                    ) : (
                                      <Badge variant="secondary" className="text-[10px] gap-1 text-muted-foreground">
                                        <WifiOff className="w-3 h-3" />
                                        {t('quran.downloadCenterView.notCached')}
                                      </Badge>
                                    )}
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
                                      onClick={() => handlePreviewTranslation(tItem.id)}
                                    >
                                      <BookOpen className="w-3.5 h-3.5" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500"
                                      onClick={() => handleRemoveTranslation(tItem.id)}
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </Button>
                                  </div>
                                </div>
                                {isDownloading && (
                                  <div className="mt-2">
                                    <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                                      <span>{t('quran.downloadCenterView.surahProgress', { completed: prog.completed, total: prog.total })}</span>
                                      <span>{progressPct}%</span>
                                    </div>
                                    <Progress value={progressPct} className="h-1.5" />
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="mt-1 h-6 text-[10px] text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 p-1 px-2"
                                      onClick={handleCancelTranslation}
                                    >
                                      {t('quran.downloadCenterView.cancel')}
                                    </Button>
                                  </div>
                                )}
                              </Card>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  </motion.section>
                )}

                {/* ── Search ──────────────────────────────────────── */}
                <div className="relative">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder={t('quran.downloadCenterView.searchTranslations')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="ps-9 h-9 rounded-xl bg-muted/40 border-border text-sm"
                  />
                </div>

                {/* ── Available Translations by Family ────────────── */}
                <motion.div
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  className="space-y-5"
                >
                  {Object.entries(groupedTranslations).map(([family, options]) => {
                    const meta = familyGroupNames[family] ?? { label: family, emoji: '🌐' };
                    return (
                      <motion.section key={family} variants={itemVariants}>
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-sm">{meta.emoji}</span>
                          <h3 className="text-sm font-semibold text-foreground">{meta.label}</h3>
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0">{options.length}</Badge>
                        </div>
                        <div className="grid gap-2">
                          <AnimatePresence>
                            {options.map((tItem) => {
                              const isCached = cachedTranslations.has(tItem.id);
                              const isActive = settings.selectedTranslations.includes(tItem.id);
                              const prog = translationProgress[tItem.id];
                              const isDownloading = prog?.isDownloading ?? false;
                              const progressPct = prog
                                ? Math.round((prog.completed / prog.total) * 100)
                                : 0;

                              return (
                                <motion.div
                                  key={tItem.id}
                                  variants={itemVariants}
                                  layout
                                  initial={{ opacity: 0, y: 6 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, scale: 0.96 }}
                                  transition={{ duration: 0.2 }}
                                >
                                  <Card className="rounded-xl border border-border bg-card p-3 group hover:bg-muted/30 transition-colors">
                                    <div className="flex items-start gap-3">
                                      <span className="text-lg mt-0.5 flex-shrink-0">{getLangFlag(tItem.language)}</span>
                                      <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <p className="text-sm font-medium text-foreground truncate">{tItem.name}</p>
                                          {isActive && (
                                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800">
                                              {t('quran.downloadCenterView.active')}
                                            </Badge>
                                          )}
                                        </div>
                                        <p className="text-xs text-muted-foreground mt-0.5">
                                          {tItem.language}{tItem.author ? ` · ${tItem.author}` : ''}
                                        </p>
                                      </div>
                                    </div>

                                    {/* Download progress */}
                                    {isDownloading && (
                                      <div className="mt-2.5">
                                        <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                                          <span>{t('quran.downloadCenterView.surahProgress', { completed: prog.completed, total: prog.total })}</span>
                                          <span>{progressPct}%</span>
                                        </div>
                                        <Progress value={progressPct} className="h-1.5" />
                                        <Button
                                          variant="ghost"
                                          size="sm"
                                          className="mt-1.5 h-6 text-[10px] text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 p-1 px-2"
                                          onClick={handleCancelTranslation}
                                        >
                                          <X className="w-3 h-3 mr-1" />
                                          {t('quran.downloadCenterView.cancel')}
                                        </Button>
                                      </div>
                                    )}

                                    {/* Action buttons */}
                                    <div className="flex items-center gap-1.5 mt-2.5">
                                      {!isCached && !isDownloading && (
                                        <Button
                                          size="sm"
                                          className="h-7 text-xs gap-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg"
                                          onClick={() => handleDownloadTranslation(tItem.id)}
                                        >
                                          <Download className="w-3 h-3" />
                                          {t('quran.downloadCenterView.download')}
                                        </Button>
                                      )}
                                      {isCached && !isDownloading && (
                                        <>
                                          <Badge variant="secondary" className="text-[10px] gap-1 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800">
                                            <CircleCheck className="w-3 h-3" />
                                            {t('quran.downloadCenterView.downloaded')}
                                          </Badge>
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-7 text-[10px] text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 p-1 px-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                                            onClick={() => handleDeleteTranslation(tItem.id)}
                                          >
                                            <Trash2 className="w-3 h-3 mr-1" />
                                            {t('quran.downloadCenterView.delete')}
                                          </Button>
                                        </>
                                      )}
                                      <div className="ml-auto">
                                        {isActive ? (
                                          <Badge variant="secondary" className="text-[10px] gap-1 text-muted-foreground">
                                            <Check className="w-3 h-3" />
                                            {t('quran.downloadCenterView.applied')}
                                          </Badge>
                                        ) : (
                                          <Button
                                            variant="outline"
                                            size="sm"
                                            className="h-7 text-[10px] gap-1 rounded-lg"
                                            onClick={() => handleApplyTranslation(tItem.id)}
                                            disabled={settings.selectedTranslations.length >= 5}
                                          >
                                            <Check className="w-3 h-3" />
                                            {t('quran.downloadCenterView.apply')}
                                          </Button>
                                        )}
                                      </div>
                                    </div>
                                  </Card>
                                </motion.div>
                              );
                            })}
                          </AnimatePresence>
                        </div>
                      </motion.section>
                    );
                  })}
                </motion.div>

                {/* ── Clear All ────────────────────────────────────── */}
                {allCachedSurahCount > 0 && (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs text-muted-foreground hover:text-red-500"
                      onClick={handleClearAllTranslationCache}
                    >
                      <Trash2 className="w-3.5 h-3.5 mr-1" />
                      {t('quran.downloadCenterView.clearAllCache', { size: translationCacheMB })}
                    </Button>
                  </div>
                )}

                {/* ── Empty state ─────────────────────────────────── */}
                {searchQuery && Object.keys(groupedTranslations).length === 0 && (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Search className="w-10 h-10 text-muted-foreground/40 mb-3" />
                    <p className="text-sm text-muted-foreground">{t('quran.downloadCenterView.noMatch', { query: searchQuery })}</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>

          {/* ════════════════════════════════════════════════════════ */}
          {/* TAB 2: ARABIC TEXT                                      */}
          {/* ════════════════════════════════════════════════════════ */}
          <TabsContent value="arabic" className="mt-3">
            <div className="pe-1">
              <div className="space-y-4 pb-8">
                {/* ── Arabic Uthmani Text Card ──────────────────────── */}
                {arabicCached && !arabicProgress?.isDownloading && (
                  <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-gradient-to-r from-emerald-50 to-emerald-100/50 dark:from-emerald-950/30 dark:to-emerald-900/20 border border-emerald-200 dark:border-emerald-800 p-3 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                      <CircleCheck className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200">{t('quran.downloadCenterView.allSurahsDownloaded')}</p>
                      <p className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">{t('quran.downloadCenterView.arabicOffline')}</p>
                    </div>
                  </motion.div>
                )}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  <Card className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-lg">🕌</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">{t('quran.downloadCenterView.arabicUthmaniText')}</p>
                        <p className="text-xs text-muted-foreground">{t('quran.downloadCenterView.arabicUthmaniDesc')}</p>
                      </div>
                      {arabicCached && !arabicProgress?.isDownloading && (
                        <Badge variant="secondary" className="text-[10px] gap-1 text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 flex-shrink-0">
                          <CircleCheck className="w-3 h-3" />
                          {t('quran.downloadCenterView.downloaded')}
                        </Badge>
                      )}
                    </div>

                    {/* Download / progress / complete states */}
                    {arabicProgress?.isDownloading ? (
                      <div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                          <span>{t('quran.downloadCenterView.surahProgress', { completed: arabicProgress.completed, total: arabicProgress.total })}</span>
                          <span className="font-medium text-foreground">
                            {arabicProgress.total > 0
                              ? Math.round((arabicProgress.completed / arabicProgress.total) * 100)
                              : 0}%
                          </span>
                        </div>
                        <Progress
                          value={arabicProgress.total > 0
                            ? (arabicProgress.completed / arabicProgress.total) * 100
                            : 0
                          }
                          className="h-2"
                        />
                        <div className="flex items-center gap-2 mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1 rounded-lg text-red-500 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30"
                            onClick={handleCancelArabic}
                          >
                            <X className="w-3.5 h-3.5" />
                            {t('quran.downloadCenterView.cancel')}
                          </Button>
                          {arabicProgress.failed > 0 && (
                            <span className="text-[10px] text-amber-600">
                              {arabicProgress.failed} {t('quran.downloadCenterView.failed')}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : arabicCached ? (
                      <div>
                        <div className="flex items-center gap-2 mb-3">
                          <CircleCheck className="w-5 h-5 text-emerald-500" />
                          <div>
                            <p className="text-sm font-medium text-foreground">{t('quran.downloadCenterView.allSurahsDownloaded')}</p>
                            <p className="text-xs text-muted-foreground">{t('quran.downloadCenterView.arabicOffline')}</p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1 rounded-lg text-red-500 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30"
                          onClick={handleDeleteArabic}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t('quran.downloadCenterView.deleteArabicText')}
                        </Button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs text-muted-foreground mb-3">
                          {t('quran.downloadCenterView.downloadArabicDesc')}
                        </p>
                        <Button
                          size="sm"
                          className="h-9 text-sm gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white shadow-sm"
                          onClick={handleDownloadArabic}
                        >
                          <Download className="w-4 h-4" />
                          {t('quran.downloadCenterView.downloadArabicText')}
                        </Button>
                      </div>
                    )}
                  </Card>
                </motion.div>

                {/* ── Individual Surahs Status ─────────────────────────── */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      {t('quran.downloadCenterView.surahs')}
                    </h3>
                    <Badge variant="secondary" className="text-[10px]">
                      {arabicCached ? '114/114' : '0/114'} {t('quran.downloadCenterView.surahs')}
                    </Badge>
                  </div>
                  <div className="max-h-[400px] overflow-y-auto rounded-xl border border-border bg-card divide-y divide-border/40">
                    {surahs.map((s) => {
                      const surahProg = arabicProgress?.isDownloading ? arabicProgress : null;
                      const isSurahDone = arabicCached && !arabicProgress?.isDownloading;
                      const isDownloading = surahProg && s.number === surahProg.completed + 1;
                      const isPending = surahProg && s.number > surahProg.completed + 1;
                      const isCompleted = surahProg && s.number <= surahProg.completed;

                      return (
                        <div key={s.number} className="flex items-center gap-3 px-3.5 py-3 hover:bg-muted/30 transition-colors">
                          <span className={`w-8 h-8 flex items-center justify-center rounded-xl text-xs font-bold flex-shrink-0 ${
                            isSurahDone || isCompleted ? 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300' :
                            isDownloading ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300' :
                            'bg-muted text-muted-foreground'
                          }`}>
                            {s.number}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-semibold text-foreground truncate">{s.englishName}</span>
                              <span className="text-[10px] text-muted-foreground">{s.numberOfAyahs} {t('quran.downloadCenterView.ayahs')}</span>
                            </div>
                            <p className="text-xs text-muted-foreground/70 truncate">{s.englishNameTranslation}</p>
                            <p className="text-xs font-arabic mt-0.5 truncate" dir="rtl">{s.name}</p>
                          </div>
                          <div className="flex-shrink-0">
                            {isSurahDone || isCompleted ? (
                              <CircleCheck className="w-4 h-4 text-emerald-500" />
                            ) : isDownloading ? (
                              <Loader2 className="w-4 h-4 text-amber-500 animate-spin" />
                            ) : isPending ? (
                              <span className="text-[10px] text-muted-foreground/50">{t('quran.downloadCenterView.notCached')}</span>
                            ) : (
                              <WifiOff className="w-4 h-4 text-muted-foreground/30" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>

                {/* ── Info note ─────────────────────────────────────── */}
                <div className="text-center">
                  <p className="text-[11px] text-muted-foreground">
                    {t('quran.downloadCenterView.arabicInfoNote')}
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ════════════════════════════════════════════════════════ */}
          {/* TAB 3: AUDIO RECITATIONS                                */}
          {/* ════════════════════════════════════════════════════════ */}
          <TabsContent value="audio" className="mt-3">
            <div className="pe-1">
              <div className="space-y-4 pb-8">
                {/* ── Reciter Selector ────────────────────────────── */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  <h2 className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2">
                    <Headphones className="w-3.5 h-3.5 text-emerald-500" />
                    {t('quran.downloadCenterView.selectReciter')}
                  </h2>
                  <ReciterPicker variant="full" />
                </motion.div>

                <Separator className="bg-border/50" />

                {selectedReciter.surahUrl ? (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                    <Card className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-start gap-2.5">
                        <Headphones className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-foreground">{selectedReciter.name}</p>
                          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                            {t('quran.downloadCenterView.fullSurahModeNote')}
                          </p>
                          {cachedSurahs.length > 0 && (
                            <div className="mt-3 flex items-center gap-3">
                              <span className="text-[11px] text-muted-foreground">
                                {t('quran.downloadCenterView.mbCached', { size: audioCacheMB })}
                              </span>
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-[11px] gap-1 rounded-lg text-red-500 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30"
                                onClick={handleDeleteAllAudio}
                              >
                                <Trash2 className="w-3 h-3" />
                                {t('quran.downloadCenterView.deleteAll')}
                              </Button>
                            </div>
                          )}
                        </div>
                      </div>
                    </Card>
                  </motion.div>
                ) : (
                  <>
                {/* ── Download Full Quran / Status ────────────────── */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
                  <Card className="rounded-xl border border-border bg-card p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center shrink-0">
                        <Volume2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="text-sm font-semibold text-foreground truncate">{selectedReciter.name}</h3>
                        <p className="text-[10px] text-muted-foreground font-arabic truncate" dir="rtl">{selectedReciter.nameArabic}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="outline" className="text-[10px]">{selectedReciter.style}</Badge>
                        {selectedReciter.folder && (
                          <Badge className="text-[9px] bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800">
                            everyayah
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Download / progress / complete states */}
                    {audioProgress?.isDownloading ? (
                      <div>
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1.5">
                          <span>
                            {t('quran.downloadCenterView.surahProgress', { completed: audioProgress.currentSurah, total: 114 })} — {t('quran.downloadCenterView.ayahsDone', { completed: audioProgress.completedAyahs })}
                          </span>
                          <span className="font-medium text-foreground">
                            {audioProgress.totalAyahs > 0
                              ? Math.round((audioProgress.completedAyahs / audioProgress.totalAyahs) * 100)
                              : 0}%
                          </span>
                        </div>
                        <Progress
                          value={audioProgress.totalAyahs > 0
                            ? (audioProgress.completedAyahs / audioProgress.totalAyahs) * 100
                            : 0
                          }
                          className="h-2"
                        />
                        <div className="flex items-center justify-between text-[10px] text-muted-foreground mt-1.5">
                          <span>{(audioProgress.bytesDownloaded / (1024 * 1024)).toFixed(1)} MB</span>
                          <span>
                            {audioSpeedBps > 0 ? `${(audioSpeedBps / (1024 * 1024)).toFixed(1)} MB/s` : '…'}
                            {audioEtaSeconds !== null && audioEtaSeconds > 0 ? ` · ~${formatEta(audioEtaSeconds)}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 text-xs gap-1 rounded-lg text-red-500 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30"
                            onClick={handleCancelFullQuran}
                          >
                            <X className="w-3.5 h-3.5" />
                            {t('quran.downloadCenterView.cancel')}
                          </Button>
                          <span className="text-[10px] text-muted-foreground ml-auto">
                            {audioProgress.failedAyahs > 0 && (
                              <span className="text-amber-600 mr-2">
                                {audioProgress.failedAyahs} {t('quran.downloadCenterView.failed')}
                              </span>
                            )}
                            {audioProgress.completedSurahs} {t('quran.downloadCenterView.surahsComplete')}
                          </span>
                        </div>
                      </div>
                    ) : allSurahsCached ? (
                      <div>
                        <div className="flex items-center gap-2 mb-3">
                          <CircleCheck className="w-5 h-5 text-emerald-500" />
                          <div>
                            <p className="text-sm font-medium text-foreground">{t('quran.downloadCenterView.allSurahsDownloaded')}</p>
                            <p className="text-xs text-muted-foreground">{t('quran.downloadCenterView.mbCached', { size: audioCacheMB })}</p>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 text-xs gap-1 rounded-lg text-red-500 border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/30"
                          onClick={handleDeleteAllAudio}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {t('quran.downloadCenterView.deleteAll')}
                        </Button>
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs text-muted-foreground mb-3">
                          {cachedSurahs.length > 0
                            ? t('quran.downloadCenterView.partialDownloaded', { count: cachedSurahs.length })
                            : t('quran.downloadCenterView.downloadFullQuran', { size: estimateFullQuranSizeMB(selectedBitrate) })
                          }
                        </p>
                        <Button
                          size="sm"
                          className="h-9 text-sm gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-700 hover:to-emerald-600 text-white shadow-sm"
                          onClick={handleDownloadFullQuran}
                        >
                          <Download className="w-4 h-4" />
                          {cachedSurahs.length > 0 ? t('quran.downloadCenterView.downloadRemaining') : t('quran.downloadCenterView.downloadFullQuran', { size: estimateFullQuranSizeMB(selectedBitrate) })}
                        </Button>
                      </div>
                    )}
                  </Card>
                </motion.div>
                  </>
                )}

                {/* ── Downloaded Surahs List ───────────────────────── */}
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      {t('quran.downloadCenterView.surahs')}
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                        {liveCachedSurahNumbers.size}/114
                      </Badge>
                    </h3>
                    {(cachedSurahs.length > 0 || audioProgress?.isDownloading) && (
                      <span className="text-[10px] text-muted-foreground">
                        {displayedAudioMB} MB
                      </span>
                    )}
                  </div>
                  <div className="max-h-[400px] overflow-y-auto rounded-xl border border-border bg-card">
                    <AnimatePresence>
                      {surahs.map((s) => {
                        const isCached = liveCachedSurahNumbers.has(s.number);
                        const surahProg = singleSurahProgress[s.number];
                        const isSurahDownloading = surahProg?.isDownloading ?? false;
                        const isCurrentFullSurah =
                          !isCached &&
                          audioProgress?.isDownloading === true &&
                          audioProgress.reciterId === selectedReciterLocal &&
                          audioProgress.currentSurah === s.number;
                        const surahProgressPct = surahProg
                          ? surahProg.percent ?? (surahProg.totalAyahs > 0
                            ? Math.round((surahProg.completedAyahs / surahProg.totalAyahs) * 100)
                            : 0)
                          : 0;
                        const estSize = estimateSurahSizeMB(s.number, selectedBitrate);

                        return (
                          <motion.div
                            key={s.number}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.15 }}
                            className={`flex items-center gap-2.5 px-3 py-2.5 border-b border-border/50 last:border-b-0 hover:bg-muted/30 transition-colors group ${
                              isCached ? '' : ''
                            }`}
                          >
                            {/* Surah number */}
                            <span className="w-7 h-7 flex items-center justify-center rounded-lg bg-muted/60 text-[11px] font-semibold text-muted-foreground flex-shrink-0">
                              {s.number}
                            </span>

                            {/* Surah info */}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-medium text-foreground truncate">
                                  {s.englishName}
                                </span>
                                <span className="text-xs text-muted-foreground/70 truncate hidden sm:inline">
                                  {s.englishNameTranslation}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                                <span>{s.numberOfAyahs} {t('quran.downloadCenterView.ayahs')}</span>
                                {!selectedReciter.surahUrl && (
                                  <>
                                    <span>·</span>
                                    <span>~{estSize} MB</span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Status & actions */}
                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              {isSurahDownloading ? (
                                <div className="flex items-center gap-1.5 w-24">
                                  <Progress value={surahProgressPct} className="h-1.5 flex-1" />
                                  <span className="text-[10px] text-muted-foreground w-7 text-right">{surahProgressPct}%</span>
                                </div>
                              ) : isCurrentFullSurah ? (
                                <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
                              ) : isCached ? (
                                <>
                                  <CircleCheck className="w-4 h-4 text-emerald-500 flex-shrink-0" />
                                  {!selectedReciter.surahUrl && (
                                    <Badge variant="secondary" className="text-[9px] px-1 py-0 hidden sm:flex">
                                      ~{estSize} MB
                                    </Badge>
                                  )}
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"
                                    onClick={() => handleDeleteSingleSurah(s.number)}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                  onClick={() => handleDownloadSingleSurah(s.number)}
                                  disabled={audioProgress?.isDownloading ?? false}
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </motion.div>
                        );
                      })}
                    </AnimatePresence>
                  </div>
                </motion.div>

                {/* ── Empty state ─────────────────────────────────── */}
                {cachedSurahs.length === 0 && !audioProgress?.isDownloading && (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <Headphones className="w-10 h-10 text-muted-foreground/40 mb-3" />
                    <p className="text-sm text-muted-foreground">{t('quran.downloadCenterView.noAudioDownloaded')}</p>
                    <p className="text-xs text-muted-foreground/70 mt-1">{t('quran.downloadCenterView.downloadRecitationsDesc')}</p>
                  </div>
                )}
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {/* ─── Preview Dialog ──────────────────────────────────────── */}
      <Dialog open={!!previewTranslation} onOpenChange={(open) => {
        if (open) return;
        previewAbortRef.current?.abort();
        previewRequestIdRef.current++;
        setPreviewTranslation(null);
        setPreviewLoading(false);
      }}>
        <DialogContent className="max-w-md max-h-[70dvh] overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-500" />
              {previewTranslation?.name ?? t('quran.downloadCenterView.preview')}
            </DialogTitle>
            <DialogDescription>
              {t('quran.previewFrom', { language: previewTranslation?.language ?? '' })}
            </DialogDescription>
          </DialogHeader>
          {previewLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="text-sm text-foreground leading-relaxed whitespace-pre-wrap bg-muted/30 rounded-xl p-4">
              {previewText || t('quran.downloadCenterView.noPreviewAvailable')}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}