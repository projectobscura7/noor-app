'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Play, Pause, SkipBack, SkipForward, Volume2, VolumeX,
  ChevronUp, X, Music, Repeat, Repeat1, Minus, Plus,
  ArrowRight, MonitorPlay, Square, Download, CheckCircle2,
  Loader2, HardDrive, RotateCcw, AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n';
import { AudioNotDownloadableError, DownloadIncompleteError } from '@/lib/download-errors';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import { useReciters } from '@/hooks/useReciters';
import {
  getCachedAudioBlobUrl,
  getCachedFullSurahBlobUrl,
  isSurahCached as checkSurahCached,
  estimateSurahSizeMB,
  getReciterBitrate,
  downloadSurahAudio,
  downloadFullSurahAudio,
  getSurahAndAyah,
  AudioStorageError,
  type AudioDownloadProgress,
} from '@/lib/audio-cache';

/* ═══════════════════════════════════════════
   Compact Number Stepper
   ═══════════════════════════════════════════ */
function NumberStepper({
  value, onChange, min, max, label,
}: {
  value: number; onChange: (v: number) => void;
  min: number; max: number; label?: string;
}) {
  const inc = () => onChange(Math.min(max, value + 1));
  const dec = () => onChange(Math.max(min, value - 1));
  return (
    <div className="flex items-center gap-0.5">
      <button
        onClick={dec}
        disabled={value <= min}
        className="w-6 h-6 rounded-md bg-muted/60 hover:bg-muted flex items-center justify-center text-muted-foreground disabled:opacity-30 transition-colors"
      >
        <Minus className="h-3 w-3" />
      </button>
      <span className="w-8 text-center text-xs font-semibold tabular-nums" aria-label={label}>
        {value}
      </span>
      <button
        onClick={inc}
        disabled={value >= max}
        className="w-6 h-6 rounded-md bg-muted/60 hover:bg-muted flex items-center justify-center text-muted-foreground disabled:opacity-30 transition-colors"
      >
        <Plus className="h-3 w-3" />
      </button>
    </div>
  );
}

/* ═══════════════════════════════════════════
   AUDIO PLAYER — single source of truth
   ═══════════════════════════════════════════ */
export default function AudioPlayer() {
  const t = useT();
  const {
    currentSurah, currentSurahData, isPlaying, setIsPlaying,
    currentPlayingAyah, setCurrentPlayingAyah, settings, updateSettings,
  } = useQuranStore();

  const { reciters } = useReciters();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const transitionGuardRef = useRef(false);
  const blobUrlRef = useRef<string | null>(null); // track blob URLs for cleanup
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(80);
  const [isMuted, setIsMuted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);
  const [seekProgress, setSeekProgress] = useState(0);

  // Download state
  const [surahIsDownloaded, setSurahIsDownloaded] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<AudioDownloadProgress | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const surahInfo = getSurahByNumber(currentSurah);
  const ayahs = currentSurahData?.ayahs || [];
  const totalAyahs = surahInfo?.numberOfAyahs || ayahs.length;
  const currentReciter = reciters.find(r => r.id === settings.selectedReciter) || reciters[0];
  const isFullSurah = !!currentReciter?.surahUrl; // per-surah MP3 (no per-ayah seeking)
  const repeatMode = isFullSurah ? 'off' as const : (settings.repeatMode || 'off') as 'off' | 'each' | 'range';
  const repeatCount = settings.repeatCount || 3;

  // Range state
  const [rangeStart, setRangeStart] = useState(() => totalAyahs > 0 ? 1 : 1);
  const [rangeEnd, setRangeEnd] = useState(() => totalAyahs > 0 ? totalAyahs : 1);

  // Update range when surah changes
  useEffect(() => {
    if (totalAyahs > 0) {
      const id = requestAnimationFrame(() => { setRangeStart(1); setRangeEnd(totalAyahs); });
      return () => cancelAnimationFrame(id);
    }
  }, [totalAyahs]);

  // Check if current surah audio is downloaded for current reciter
  useEffect(() => {
    checkSurahCached(settings.selectedReciter, currentSurah).then(setSurahIsDownloaded);
  }, [settings.selectedReciter, currentSurah]);

  // Instantly restart playback when reciter changes while audio is playing
  const prevReciterRef = useRef(settings.selectedReciter);
  useEffect(() => {
    if (prevReciterRef.current !== settings.selectedReciter) {
      const oldReciter = prevReciterRef.current;
      prevReciterRef.current = settings.selectedReciter;
      // If audio is currently playing, restart current ayah with new reciter
      if (isPlaying && currentPlayingAyah !== null && ayahs.length > 0) {
        const ayahIdx = currentPlayingAyah - 1; // currentPlayingAyah is 1-based
        const ayah = ayahs[ayahIdx];
        if (ayah && audioRef.current) {
          const reciterObj = reciters.find(r => r.id === settings.selectedReciter);
          const newUrl = buildAudioUrl(settings.selectedReciter, ayah.number, reciterObj?.quality || 128);
          const currentTime = audioRef.current.currentTime;
          audioRef.current.src = newUrl;
          audioRef.current.currentTime = currentTime;
          audioRef.current.play().catch(() => {});
        }
      }
    }
  }, [settings.selectedReciter]);

  // Download handler for current surah
  const handleDownloadSurah = useCallback(() => {
    if (downloadProgress?.isDownloading) {
      downloadAbortRef.current?.abort();
      downloadAbortRef.current = null;
      setDownloadProgress(null);
      return;
    }
    const ac = new AbortController();
    downloadAbortRef.current = ac;
    const download = isFullSurah ? downloadFullSurahAudio : downloadSurahAudio;
    download(currentSurah, settings.selectedReciter, setDownloadProgress, ac.signal)
      .then(() => {
        setSurahIsDownloaded(true);
        toast.success(
          t('quran.downloadCenterView.surahDownloaded', {
            name: getSurahByNumber(currentSurah)?.englishName ?? '',
          })
        );
      })
      .catch((err: unknown) => {
        setDownloadProgress(null);
        if (err instanceof AudioStorageError) {
          toast.error(t('quran.downloadCenterView.storageFull'));
        } else if (err instanceof AudioNotDownloadableError) {
          toast.info(t('quran.downloadCenterView.streamingOnly'));
        } else if (err instanceof DownloadIncompleteError) {
          toast.error(
            t('quran.downloadCenterView.audioSurahIncomplete', {
              cached: err.completed,
              total: err.total,
            })
          );
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          toast.info(t('quran.downloadCenterView.downloadCancelled'));
        } else {
          toast.error(t('quran.downloadCenterView.downloadFailed'));
        }
      })
      .finally(() => {
        if (downloadAbortRef.current === ac) downloadAbortRef.current = null;
      });
  }, [currentSurah, settings.selectedReciter, downloadProgress?.isDownloading, isFullSurah, t]);

  const surahSizeEstimate = estimateSurahSizeMB(currentSurah, getReciterBitrate(currentReciter));

  // Refs for audio callbacks
  const playNextRef = useRef<(idx: number, retry?: boolean) => void>(() => {});
  const rangeRef = useRef({ start: rangeStart, end: rangeEnd });
  const ayahRepeatRef = useRef(0);
  const rangeRepeatRef = useRef(0);
  const handleStopRef = useRef<() => void>(() => {});
  const retryRef = useRef<{ ayahIndex: number; isRetry: boolean } | null>(null);

  useEffect(() => { rangeRef.current = { start: rangeStart, end: rangeEnd }; }, [rangeStart, rangeEnd]);

  // ── Clean up current audio element and revoke blob URLs ──
  const destroyAudio = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
      audioRef.current = null;
    }
    // Revoke any blob URL we created
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  // ── Full Stop (destroy audio, reset everything) ──
  const handleFullStop = useCallback(() => {
    destroyAudio();
    setIsPlaying(false);
    setCurrentPlayingAyah(null);
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);
    setLoading(false);
    setError(null);
    ayahRepeatRef.current = 0;
    rangeRepeatRef.current = 0;
  }, [destroyAudio, setIsPlaying, setCurrentPlayingAyah]);

  // ── Stop (destroy audio, keep progress/time for visual state) ──
  const handleStop = useCallback(() => {
    transitionGuardRef.current = false;
    destroyAudio();
    setIsPlaying(false);
    setLoading(false);
    setError(null);
  }, [destroyAudio, setIsPlaying]);

  useEffect(() => { handleStopRef.current = handleFullStop; }, [handleFullStop]);

  // ── Build audio URL (proxied through our API to avoid CORS/CSP issues) ──
  const buildAudioUrl = useCallback((reciterId: string, absoluteAyah: number, quality: number = 128): string => {
    const reciterObj = reciters.find(r => r.id === reciterId);
    if (reciterObj?.surahUrl) {
      // Same-origin streaming proxy; the admin template never reaches the client.
      return `/api/quran/audio/surah/${encodeURIComponent(reciterId)}/${currentSurah}`;
    }
    if (reciterObj?.folder) {
      // everyayah.com — surah+ayah format
      const { surah, ayah } = getSurahAndAyah(absoluteAyah);
      return `/api/quran/audio/everyayah/${reciterObj.folder}/${String(surah).padStart(3, '0')}${String(ayah).padStart(3, '0')}`;
    }
    return `/api/quran/audio/${reciterId}/${absoluteAyah}?quality=${quality}`;
  }, [currentSurah]);

  // ── Play ayah by 0-based index ──
  const playAyahByIndex = useCallback(async (ayahIndex: number, isRetry = false) => {
    const currentAyahs = ayahs;
    const store = useQuranStore.getState();
    const reciterObj = reciters.find(r => r.id === store.settings.selectedReciter);

    // Full-surah mode: load entire surah MP3 once, ignore per-ayah logic
    if (reciterObj?.surahUrl) {
      destroyAudio();
      const ac = new AbortController();
      abortRef.current = ac;
      transitionGuardRef.current = true;
      setLoading(true);
      setError(null);
      setCurrentPlayingAyah(1);

      // Prefer the downloaded MP3 so playback works offline and instantly.
      // The blob URL is revoked by destroyAudio/unmount cleanup.
      const cachedUrl = await getCachedFullSurahBlobUrl(
        store.settings.selectedReciter,
        currentSurah
      );
      if (ac.signal.aborted) {
        if (cachedUrl) URL.revokeObjectURL(cachedUrl);
        return;
      }
      if (cachedUrl) blobUrlRef.current = cachedUrl;

      const url = cachedUrl ?? buildAudioUrl(store.settings.selectedReciter, 1);
      try {
        const audio = new Audio();
        audioRef.current = audio;
        audio.src = url;
        audio.volume = isMuted ? 0 : volume / 100;
        audio.playbackRate = store.settings.playbackSpeed || 1;

        await new Promise<void>((resolve, reject) => {
          const onCanPlay = () => { ac.signal.removeEventListener('abort', onAbort); resolve(); };
          const onError = () => { ac.signal.removeEventListener('abort', onAbort); reject(new Error('load failed')); };
          const onAbort = () => reject(new Error('aborted'));
          ac.signal.addEventListener('abort', onAbort);
          audio.addEventListener('canplay', onCanPlay, { once: true, signal: ac.signal });
          audio.addEventListener('error', onError, { once: true, signal: ac.signal });
          audio.load();
        });

        if (ac.signal.aborted) return;
        audio.addEventListener('ended', () => { setIsPlaying(false); setCurrentPlayingAyah(null); }, { once: true, signal: ac.signal });
        audio.addEventListener('timeupdate', () => { setCurrentTime(audio.currentTime); setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0); }, { signal: ac.signal });
        audio.addEventListener('loadedmetadata', () => setDuration(audio.duration), { once: true, signal: ac.signal });
        setDuration(audio.duration || 0);
        await audio.play();
        setIsPlaying(true);
        setLoading(false);
      } catch (e: any) {
        if (e?.message === 'aborted') return;
        console.error('[AudioPlayer] Full surah failed:', e);
        setError('quran.audioErrNotFound');
        setLoading(false);
      }
      return;
    }

    const { start, end } = rangeRef.current;
    const mode = (store.settings.repeatMode || 'off') as 'off' | 'each' | 'range';
    const count = store.settings.repeatCount || 3;

    const startIndex = Math.max(0, start - 1);
    const endIndex = Math.min(currentAyahs.length - 1, end - 1);

    if (ayahIndex < startIndex || ayahIndex > endIndex || ayahIndex >= currentAyahs.length) {
      if (mode === 'range' && rangeRepeatRef.current < count - 1) {
        rangeRepeatRef.current++;
        ayahRepeatRef.current = 0;
        playNextRef.current(startIndex);
      } else {
        handleStopRef.current();
      }
      return;
    }

    const ayah = currentAyahs[ayahIndex];
    if (!ayah) return;

    // Destroy previous audio and its listeners
    destroyAudio();

    const ac = new AbortController();
    abortRef.current = ac;
    transitionGuardRef.current = true;

    setLoading(true);
    setError(null);
    setCurrentPlayingAyah(ayah.numberInSurah);

    const reciter = store.settings.selectedReciter;
    const reciterObj2 = reciters.find(r => r.id === reciter);
    const proxyUrl = buildAudioUrl(reciter, ayah.number, reciterObj2?.quality || 128);

    // ─── Fetch audio data FIRST (before creating Audio element) ───
    // This lets us properly handle CDN errors (403, 404, etc.)
    // instead of getting confusing "format not supported" errors.
    let blobUrl: string | undefined;

    // 1. Try browser cache first (instant, no network)
    try {
      const cachedUrl = await getCachedAudioBlobUrl(reciter, ayah.number);
      if (ac.signal.aborted) { transitionGuardRef.current = false; return; }
      if (cachedUrl) {
        blobUrl = cachedUrl;
        blobUrlRef.current = cachedUrl;
      }
    } catch {
      // Cache lookup failed — continue to fetch
    }

    // 2. If not cached, fetch via proxy
    if (!blobUrl) {
      try {
        const resp = await fetch(proxyUrl, { signal: ac.signal });
        if (ac.signal.aborted) { transitionGuardRef.current = false; return; }

        if (!resp.ok) {
          const body = await resp.text().catch(() => '');
          let userMessage = 'quran.audioErrNotAvailable';
          if (resp.status === 403) {
            userMessage = 'quran.audioErrReciterUnavailable';
          } else if (resp.status === 404) {
            userMessage = 'quran.audioErrNotFound';
          } else if (resp.status >= 500) {
            userMessage = 'quran.audioErrServer';
          }
          console.error(`[AudioPlayer] Proxy returned ${resp.status} for ayah ${ayah.numberInSurah}:`, body.slice(0, 200));
          setLoading(false);
          setError(userMessage);
          setIsPlaying(false);
          transitionGuardRef.current = false;
          return;
        }

        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('audio')) {
          console.error(`[AudioPlayer] Unexpected content-type: ${contentType} for ayah ${ayah.numberInSurah}`);
          setLoading(false);
          setError('quran.audioErrInvalidResponse');
          setIsPlaying(false);
          transitionGuardRef.current = false;
          return;
        }

        const arrayBuf = await resp.arrayBuffer();
        if (ac.signal.aborted) { transitionGuardRef.current = false; return; }

        const blob = new Blob([arrayBuf], { type: 'audio/mpeg' });
        blobUrl = URL.createObjectURL(blob);
        blobUrlRef.current = blobUrl;
      } catch (fetchErr: unknown) {
        if (ac.signal.aborted) { transitionGuardRef.current = false; return; }
        const errMsg = fetchErr instanceof Error ? fetchErr.message : 'Unknown error';
        console.error(`[AudioPlayer] Fetch failed for ayah ${ayah.numberInSurah}:`, errMsg);
        setLoading(false);
        setError('quran.audioErrNetwork');
        setIsPlaying(false);
        transitionGuardRef.current = false;
        return;
      }
    }

    // Bail out if aborted during fetch
    if (ac.signal.aborted) { transitionGuardRef.current = false; return; }

    // ─── Now create Audio element with the verified blob URL ───
    const audio = new Audio(blobUrl);
    audio.volume = isMuted ? 0 : volume / 100;
    audioRef.current = audio;

    let playedSuccessfully = false;
    let metaFired = false;

    const onMeta = () => {
      if (ac.signal.aborted) return;
      metaFired = true;
      setDuration(audio.duration);
    };
    const onCanPlay = () => {
      if (ac.signal.aborted) return;
      // Only clear loading when we know audio can actually play
      if (!playedSuccessfully) {
        setLoading(false);
      }
    };
    const onTime = () => {
      if (ac.signal.aborted) return;
      setCurrentTime(audio.currentTime);
      setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0);
    };
    const onEnded = () => {
      if (ac.signal.aborted) return;
      const s = useQuranStore.getState();
      const m = (s.settings.repeatMode || 'off') as 'off' | 'each' | 'range';
      const c = s.settings.repeatCount || 3;

      if (m === 'each') {
        if (ayahRepeatRef.current < c - 1) {
          ayahRepeatRef.current++;
          audio.currentTime = 0;
          audio.play().catch(() => {});
        } else {
          ayahRepeatRef.current = 0;
          if (ayahIndex < endIndex) {
            playNextRef.current(ayahIndex + 1);
          } else if (rangeRepeatRef.current < c - 1) {
            rangeRepeatRef.current++;
            playNextRef.current(startIndex);
          } else {
            handleStopRef.current();
          }
        }
      } else {
        if (ayahIndex < endIndex) {
          playNextRef.current(ayahIndex + 1);
        } else if (m === 'range' && rangeRepeatRef.current < c - 1) {
          rangeRepeatRef.current++;
          ayahRepeatRef.current = 0;
          playNextRef.current(startIndex);
        } else {
          handleStopRef.current();
        }
      }
    };
    const onError = (e: Event) => {
      if (ac.signal.aborted) return;
      const mediaErr = (e.target as HTMLAudioElement).error;
      const errCode = mediaErr?.code;
      let errMessage = 'quran.audioErrPlaybackFailed';
      if (errCode === 1) errMessage = 'quran.audioErrAborted';
      else if (errCode === 2) errMessage = 'quran.audioErrNetwork';
      else if (errCode === 3) errMessage = 'quran.audioErrDecoding';
      else if (errCode === 4) errMessage = 'quran.audioErrFormatUnsupported';

      console.error('[AudioPlayer] Error playing ayah', ayah.numberInSurah, ':', errMessage, mediaErr?.message);

      setLoading(false);
      setError(errMessage);
      // Only reset if this is still the current audio
      if (audioRef.current === audio) {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('loadedmetadata', onMeta, { signal: ac.signal });
    audio.addEventListener('canplay', onCanPlay, { signal: ac.signal });
    audio.addEventListener('timeupdate', onTime, { signal: ac.signal });
    audio.addEventListener('ended', onEnded, { signal: ac.signal });
    audio.addEventListener('error', onError, { signal: ac.signal });

    // ─── CRITICAL FIX: Call play() immediately, no async gaps ───
    try {
      await audio.play();
      playedSuccessfully = true;
      setIsPlaying(true);
      setLoading(false);
      setError(null);
    } catch (err: unknown) {
      if (ac.signal.aborted) { transitionGuardRef.current = false; return; }

      const playErr = err as DOMException;
      console.error('[AudioPlayer] play() rejected:', playErr.name, playErr.message);

      if (playErr.name === 'NotAllowedError') {
        // Autoplay blocked — set error, don't retry
        setError('quran.audioErrTapPlay');
        setLoading(false);
        setIsPlaying(false);
      } else if (playErr.name === 'AbortError') {
        // Aborted by us, silently ignore
      } else {
        // Network or other error — set up retry
        setLoading(false);
        setError('quran.audioErrTapRetry');
        setIsPlaying(false);
        // Store retry info via ref to avoid self-reference
        retryRef.current = { ayahIndex, isRetry: true };
        // Retry once automatically after a short delay
        if (!isRetry) {
          const retryIdx = ayahIndex;
          setTimeout(() => {
            if (ac.signal.aborted) return;
            if (audioRef.current === audio && !playedSuccessfully) {
              playNextRef.current(retryIdx, true);
            }
          }, 1000);
        }
      }
    }

    transitionGuardRef.current = false;
  }, [ayahs, destroyAudio, setCurrentPlayingAyah, setIsPlaying, isMuted, volume, buildAudioUrl, t]);

  useEffect(() => {
    playNextRef.current = (idx: number, retry = false) => playAyahByIndex(idx, retry);
  }, [playAyahByIndex]);

  // ── React to external changes (per-ayah play buttons in ReaderView) ──
  const prevPlayingAyah = useRef(currentPlayingAyah);
  useEffect(() => {
    // Only react if the ayah changed from outside (not by our own setCurrentPlayingAyah)
    if (currentPlayingAyah && currentPlayingAyah !== prevPlayingAyah.current && isPlaying) {
      const idx = ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah);
      if (idx >= 0) {
        ayahRepeatRef.current = 0;
        rangeRepeatRef.current = 0;
        const id = requestAnimationFrame(() => playAyahByIndex(idx));
        return () => cancelAnimationFrame(id);
      }
    }
    prevPlayingAyah.current = currentPlayingAyah;
  }, [currentPlayingAyah, isPlaying, ayahs, playAyahByIndex]);

  // ── Full stop when surah changes (stale audio from different surah) ──
  const prevSurahRef = useRef(currentSurah);
  useEffect(() => {
    if (currentSurah !== prevSurahRef.current) {
      prevSurahRef.current = currentSurah;
      const id = requestAnimationFrame(() => handleFullStop());
      return () => cancelAnimationFrame(id);
    }
  }, [currentSurah, handleFullStop]);

  // ── Cleanup on unmount ──
  useEffect(() => {
    return () => {
      destroyAudio();
      const store = useQuranStore.getState();
      store.setIsPlaying(false);
      store.setCurrentPlayingAyah(null);
      store.setIsAudioStopped(false);
    };
  }, [destroyAudio]);

  // ── Handlers ──
  const handlePlayPause = () => {
    // Clear error when user interacts
    if (error) setError(null);

    if (isPlaying) {
      // Currently playing → pause
      audioRef.current?.pause();
      setIsPlaying(false);
    } else if (audioRef.current && currentPlayingAyah) {
      // Paused with existing audio → resume
      audioRef.current.play().catch((err) => {
        if (err.name !== 'AbortError') {
          // If resume fails (e.g. network), fallback to fresh play
          const { start } = rangeRef.current;
          const idx = ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah);
          const effectiveIdx = idx >= 0 ? idx : start - 1;
          ayahRepeatRef.current = 0;
          rangeRepeatRef.current = 0;
          playAyahByIndex(effectiveIdx);
        }
      });
      setIsPlaying(true);
    } else {
      // No audio loaded → start fresh from range start (or specific ayah)
      const { start } = rangeRef.current;
      const idx = currentPlayingAyah
        ? ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah)
        : -1;
      const effectiveIdx = idx >= 0 ? idx : start - 1;
      ayahRepeatRef.current = 0;
      rangeRepeatRef.current = 0;
      playAyahByIndex(effectiveIdx);
    }
  };

  // ── Replay: restart the current ayah from the beginning ──
  const handleReplay = () => {
    setError(null);
    if (currentPlayingAyah) {
      const idx = ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah);
      if (idx >= 0) {
        ayahRepeatRef.current = 0;
        rangeRepeatRef.current = 0;
        playAyahByIndex(idx);
        return;
      }
    }
    // Fallback: start from range start
    const { start } = rangeRef.current;
    ayahRepeatRef.current = 0;
    rangeRepeatRef.current = 0;
    playAyahByIndex(start - 1);
  };

  const handlePrev = () => {
    if (transitionGuardRef.current) return;
    setError(null);
    const idx = currentPlayingAyah
      ? ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah)
      : 0;
    playAyahByIndex(Math.max(rangeStart - 1, idx - 1));
  };

  const handleNext = () => {
    if (transitionGuardRef.current) return;
    setError(null);
    const idx = currentPlayingAyah
      ? ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah)
      : 0;
    playAyahByIndex(Math.min(rangeEnd - 1, idx + 1));
  };

  const handleSeek = (value: number[]) => {
    if (audioRef.current && duration) {
      audioRef.current.currentTime = (value[0] / 100) * duration;
      setCurrentTime(audioRef.current.currentTime);
      setProgress(value[0]);
    }
  };

  const handleSeekStart = (value: number[]) => {
    setIsSeeking(true);
    setSeekProgress(value[0]);
  };

  const handleSeekEnd = (value: number[]) => {
    setIsSeeking(false);
    if (audioRef.current && duration) {
      audioRef.current.currentTime = (value[0] / 100) * duration;
      setCurrentTime(audioRef.current.currentTime);
      setProgress(value[0]);
    }
  };

  const handleVolumeChange = (value: number[]) => {
    setVolume(value[0]);
    if (audioRef.current) audioRef.current.volume = value[0] / 100;
    setIsMuted(value[0] === 0);
  };

  const formatTime = (t: number) => {
    if (!t || !isFinite(t)) return '0:00';
    const m = Math.floor(t / 60);
    const s = Math.floor(t % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const currentAyahText = currentPlayingAyah
    ? ayahs.find(a => a.numberInSurah === currentPlayingAyah)?.text?.slice(0, 45)
    : null;

  // Only render the player bar when the user has actually started playback
  if (!currentSurahData) return null;
  if (!currentPlayingAyah && !error) return null;

  return (
    <>
      {/* ═══ MINI PLAYER ═══ */}
      <div
        data-audio-player
        className="bg-card/95 backdrop-blur-xl border-t border-border/40 shrink-0"
      >
        {/* Seekable progress bar — thin visual with generous touch target */}
        <div
          className="relative h-6 flex items-center cursor-pointer group -mt-1 touch-none select-none"
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            setIsSeeking(true);
            setSeekProgress(pct);
            if (audioRef.current && duration) {
              audioRef.current.currentTime = (pct / 100) * duration;
              setCurrentTime(audioRef.current.currentTime);
            }
          }}
          onPointerMove={(e) => {
            if (!isSeeking) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            setSeekProgress(pct);
          }}
          onPointerUp={(e) => {
            if (!isSeeking) return;
            e.currentTarget.releasePointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const pct = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
            setIsSeeking(false);
            if (audioRef.current && duration) {
              audioRef.current.currentTime = (pct / 100) * duration;
              setCurrentTime(audioRef.current.currentTime);
              setProgress(pct);
            }
          }}
        >
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[3px] bg-muted/50 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-150 ease-out"
              style={{ width: `${isSeeking ? seekProgress : progress}%` }}
            />
          </div>
          {/* Seek thumb — appears on hover/focus */}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-emerald-500 shadow-sm opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity pointer-events-none"
            style={{ left: `${isSeeking ? seekProgress : progress}%` }}
          />
          <div className="absolute inset-0" />
        </div>
        <div className="flex items-center gap-2 px-2 sm:px-3 py-1">
          {/* Play/Pause button */}
          <Button
            size="icon"
            className={`h-8 w-8 rounded-full shrink-0 ${
              error
                ? 'bg-red-500 hover:bg-red-600 text-white'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
            }`}
            onClick={handlePlayPause}
            disabled={loading}
            aria-label={isPlaying ? t('quran.pause') : t('quran.play')}
          >
            {loading ? (
              <div className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 ml-0.5" />
            )}
          </Button>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-medium truncate">
                {error
                  ? t(error)
                  : currentPlayingAyah
                    ? `${surahInfo?.englishName} : ${currentPlayingAyah}`
                    : t('quran.playSurah', { name: surahInfo?.englishName ?? '' })}
              </p>
              {repeatMode !== 'off' && !error && (
                <span className="text-[9px] text-amber-600 dark:text-amber-400 font-medium shrink-0">
                  ×{repeatCount}
                </span>
              )}
              {isPlaying && !error && (
                <div className="flex items-end gap-[2px] h-3.5 shrink-0">
                  <div className="w-[2.5px] bg-emerald-500 rounded-full animate-pulse" style={{ height: '40%', animationDelay: '0ms', animationDuration: '0.6s' }} />
                  <div className="w-[2.5px] bg-emerald-500 rounded-full animate-pulse" style={{ height: '100%', animationDelay: '0.15s', animationDuration: '0.6s' }} />
                  <div className="w-[2.5px] bg-emerald-500 rounded-full animate-pulse" style={{ height: '60%', animationDelay: '0.3s', animationDuration: '0.6s' }} />
                </div>
              )}
            </div>
            {currentAyahText && !error && (
              <p className="text-[10px] text-muted-foreground truncate" dir="rtl">{currentAyahText}...</p>
            )}
          </div>

          {/* Replay button */}
          {(currentPlayingAyah || error) && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                  onClick={handleReplay}
                  disabled={loading}
                  aria-label={t('a11y.replayAyah')}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('a11y.replayAyah')}</TooltipContent>
            </Tooltip>
          )}

          <span className="text-[10px] text-muted-foreground tabular-nums shrink-0">
            {isSeeking ? formatTime((seekProgress / 100) * duration) : formatTime(currentTime)}
          </span>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => setIsExpanded(true)}
                aria-label={t('a11y.playbackOptions')}
              >
                <ChevronUp className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{t('a11y.playbackOptions')}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* ═══ EXPANDED PLAYER (overlay) ═══ */}
      <AnimatePresence>
        {isExpanded && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[2px]"
              onClick={() => setIsExpanded(false)}
            />

            <motion.div
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 40 }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border/50 rounded-t-2xl shadow-2xl max-h-[75dvh] overflow-hidden pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)]"
            >
              <div className="flex justify-center pt-2 pb-1">
                <div className="w-8 h-1 rounded-full bg-muted-foreground/20" />
              </div>

              <div className="overflow-y-auto overscroll-contain px-4 pb-6 space-y-4 max-h-[calc(75dvh-20px)]">
                {/* Header */}
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">{surahInfo?.englishName}</h3>
                    <p className="text-[10px] text-muted-foreground">{currentReciter.name}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => { setIsExpanded(false); }}
                    aria-label={t('common.close')}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>

                {/* Error banner */}
                {error && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1">{t(error)}</span>
                    <button
                      className="text-[10px] font-medium underline shrink-0"
                      onClick={handleReplay}
                    >
                      {t('common.retry')}
                    </button>
                  </div>
                )}

                {/* Progress */}
                <div className="space-y-1">
                  <Slider
                    value={[progress]}
                    max={100}
                    step={0.5}
                    onValueChange={handleSeek}
                    aria-label={t('a11y.playbackPosition')}
                    className="[&_[role=slider]]:h-3.5 [&_[role=slider]]:w-3.5 [&_[role=slider]]:bg-emerald-500 [&_[role=slider]]:border-emerald-500 [&_[data-orientation=horizontal]>.bg-primary]:bg-emerald-500"
                  />
                  <div className="flex justify-between text-[10px] text-muted-foreground tabular-nums">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>
                </div>

                {/* Transport Controls */}
                <div className="flex items-center justify-center gap-3">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-9 w-9" onClick={handlePrev} aria-label={t('a11y.previousAyah')}>
                        <SkipBack className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t('a11y.previousAyah')}</TooltipContent>
                  </Tooltip>

                  {/* Replay button */}
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-muted-foreground hover:text-amber-500"
                        onClick={handleReplay}
                        disabled={loading}
                        aria-label={t('a11y.replayAyah')}
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t('a11y.replayAyah')}</TooltipContent>
                  </Tooltip>

                  <Button
                    size="icon"
                    className={`h-12 w-12 rounded-full text-white shadow-lg ${
                      error
                        ? 'bg-red-500 hover:bg-red-600 shadow-red-500/20'
                        : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                    }`}
                    onClick={handlePlayPause}
                    disabled={loading}
                    aria-label={isPlaying ? t('quran.pause') : t('quran.play')}
                  >
                    {loading ? (
                      <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : isPlaying ? (
                      <Pause className="h-5 w-5" />
                    ) : (
                      <Play className="h-5 w-5 ml-0.5" />
                    )}
                  </Button>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-9 w-9" onClick={handleNext} aria-label={t('a11y.nextAyah')}>
                        <SkipForward className="h-4 w-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t('a11y.nextAyah')}</TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 text-muted-foreground hover:text-red-500"
                        onClick={handleStop}
                        aria-label={t('a11y.stop')}
                      >
                        <Square className="h-4 w-4" fill="currentColor" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{t('a11y.stop')}</TooltipContent>
                  </Tooltip>
                </div>

                <Separator />

                {/* Range */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Music className="h-3.5 w-3.5 text-violet-500" />
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.range')}</span>
                    {rangeStart === 1 && rangeEnd === totalAyahs && (
                      <span className="text-[9px] text-muted-foreground/60 ml-auto">{t('quran.allAyahs')}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 justify-center">
                    <span className="text-[10px] text-muted-foreground w-8">{t('quran.from')}</span>
                    <NumberStepper
                      label={t('quran.startAyah')}
                      value={rangeStart}
                      onChange={(v) => { setRangeStart(v); if (v > rangeEnd) setRangeEnd(v); }}
                      min={1}
                      max={totalAyahs}
                    />
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/40" />
                    <span className="text-[10px] text-muted-foreground w-6">{t('quran.to')}</span>
                    <NumberStepper
                      label={t('quran.endAyah')}
                      value={rangeEnd}
                      onChange={(v) => { setRangeEnd(v); if (v < rangeStart) setRangeStart(v); }}
                      min={1}
                      max={totalAyahs}
                    />
                    <span className="text-[10px] text-muted-foreground">/ {totalAyahs}</span>
                  </div>
                </div>

                {/* Repeat */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Repeat className="h-3.5 w-3.5 text-amber-500" />
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.repeat')}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { value: 'off', label: t('quran.repeatOff'), icon: null },
                      { value: 'each', label: t('quran.repeatEachAyah'), icon: Repeat1 },
                      { value: 'range', label: t('quran.range'), icon: Repeat },
                    ] as const).map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        onClick={() => updateSettings({ repeatMode: value })}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all flex items-center justify-center gap-1 ${
                          repeatMode === value
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {Icon && <Icon className="h-3 w-3" />}
                        {label}
                      </button>
                    ))}
                  </div>

                  {repeatMode !== 'off' && (
                    <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                      <span className="text-[10px] text-muted-foreground">×</span>
                      {[1, 2, 3, 5, 10].map(n => (
                        <button
                          key={n}
                          onClick={() => updateSettings({ repeatCount: n })}
                          className={`w-7 h-6 rounded-md text-[11px] font-semibold transition-all ${
                            repeatCount === n
                              ? 'bg-emerald-600 text-white'
                              : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                      <span className="text-[10px] text-muted-foreground">
                        {repeatMode === 'each' ? t('quran.perAyah') : t('quran.perRange')}
                      </span>
                    </div>
                  )}
                </div>

                <Separator />

                {/* Volume + Auto-scroll + Reciter */}
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        const newMuted = !isMuted;
                        setIsMuted(newMuted);
                        if (audioRef.current) audioRef.current.volume = newMuted ? 0 : volume / 100;
                      }}
                      className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-foreground shrink-0"
                    >
                      {isMuted || volume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                    <Slider
                      value={[isMuted ? 0 : volume]}
                      max={100}
                      step={1}
                      onValueChange={handleVolumeChange}
                      className="flex-1 h-1 [&_[role=slider]]:h-3 [&_[role=slider]]:w-3 [&_[role=slider]]:bg-emerald-500"
                    />
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5 flex-1 min-w-0">
                      <MonitorPlay className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <Label className="text-[11px] text-muted-foreground shrink-0">{t('quran.autoScroll')}</Label>
                      <Switch
                        checked={settings.autoScroll}
                        onCheckedChange={(v) => updateSettings({ autoScroll: v })}
                        className="ml-auto"
                      />
                    </div>

                    <Separator orientation="vertical" className="h-5" />

                    <Select
                      value={settings.selectedReciter}
                      onValueChange={(v) => updateSettings({ selectedReciter: v })}
                    >
                      <SelectTrigger className="h-7 text-[10px] w-auto min-w-[100px] sm:min-w-[140px] border-dashed">
                        <Music className="h-3 w-3 mr-1 text-muted-foreground" />
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {reciters.map(r => (
                          <SelectItem key={r.id} value={r.id} className="text-xs">
                            {r.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <Separator />

                {/* Download */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Download className="h-3.5 w-3.5 text-sky-500" />
                    <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.offlineAudio')}</span>
                    {surahIsDownloaded && (
                      <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-medium ml-auto flex items-center gap-0.5">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        {t('quran.saved')}
                      </span>
                    )}
                  </div>

                  <button
                    onClick={handleDownloadSurah}
                    className={`w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-[11px] font-medium transition-all ${
                      downloadProgress?.isDownloading
                        ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20'
                        : surahIsDownloaded
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                        : 'bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20'
                    }`}
                  >
                    {downloadProgress?.isDownloading ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        {isFullSurah
                          ? `${downloadProgress.percent ?? 0}%`
                          : `${downloadProgress.completedAyahs}/${downloadProgress.totalAyahs} ${t('quran.downloadCenterView.ayahs')}`}
                        {!isFullSurah && (
                          <span className="text-[10px] opacity-60">({Math.round((downloadProgress.completedAyahs / downloadProgress.totalAyahs) * 100)}%)</span>
                        )}
                      </>
                    ) : surahIsDownloaded ? (
                      <>
                        <HardDrive className="h-3.5 w-3.5" />
                        {t('quran.downloadedTapRedownload')}
                      </>
                    ) : (
                      <>
                        <Download className="h-3.5 w-3.5" />
                        {t('quran.downloadThisSurah')}
                        {!isFullSurah && (
                          <span className="text-[10px] opacity-60">(~{surahSizeEstimate} MB)</span>
                        )}
                      </>
                    )}
                  </button>

                  {downloadProgress?.isDownloading && (
                    <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full bg-sky-500 transition-all duration-200"
                        style={{ width: `${isFullSurah ? downloadProgress.percent ?? 0 : (downloadProgress.completedAyahs / downloadProgress.totalAyahs) * 100}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}