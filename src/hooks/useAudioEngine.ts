'use client';

import { useState, useRef, useCallback, useEffect } from 'react';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import type { EditionVerse } from '@/lib/quran-types';
import { getCachedAudioBlobUrl, isAyahCached } from '@/lib/audio-cache';

export type RepeatMode = 'none' | 'one' | 'all' | 'range';

export interface AudioEngineState {
  isPlaying: boolean;
  loading: boolean;
  progress: number;
  currentTime: number;
  duration: number;
  currentAyahNum: number | null;
  currentSurahNum: number;
  repeatMode: RepeatMode;
  volume: number;
  isMuted: boolean;
  playbackSpeed: number;
  rangeStart: number | null;
  rangeEnd: number | null;
  error: string | null;
  audioDelay: number;
  audioRepeatCount: number;
  repeatCounter: number;
  surahInfo: ReturnType<typeof getSurahByNumber> | null;
  currentAyahData: EditionVerse | null;
  totalAyahs: number;
}

export interface AudioEngineActions {
  play: (ayahNumberInSurah?: number) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  next: () => void;
  prev: () => void;
  seek: (percent: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  setRepeatMode: (mode: RepeatMode) => void;
  setPlaybackSpeed: (speed: number) => void;
  setRange: (start: number | null, end: number | null) => void;
  setAudioDelay: (delay: number) => void;
  setAudioRepeatCount: (count: number) => void;
  playFromReader: (surahNum: number, ayahNumberInSurah: number, absoluteAyahNumber: number) => void;
  playSurah: () => void;
}

const CDN_BASE = 'https://cdn.islamic.network/quran/audio/128';

export function useAudioEngine(): AudioEngineState & AudioEngineActions {
  const {
    currentSurah, currentSurahData, settings, updateSettings,
    setIsPlaying, setCurrentPlayingAyah,
    setCurrentSurah, setCurrentView,
    markVerseRead, markTodayRead,
    setIsAudioStopped, setAudioRepeatCounter,
  } = useQuranStore();

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [rangeStart, setRangeStartState] = useState<number | null>(null);
  const [rangeEnd, setRangeEndState] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [repeatCounter, setRepeatCounterState] = useState(0);

  // Refs for stable access in callbacks
  const repeatModeRef = useRef<RepeatMode>(settings.audioRepeatMode);
  const rangeStartRef = useRef<number | null>(null);
  const rangeEndRef = useRef<number | null>(null);
  const ayahsRef = useRef(currentSurahData?.ayahs || []);
  const surahRef = useRef(currentSurah);
  const speedRef = useRef(settings.playbackSpeed);
  const volumeRef = useRef(settings.audioVolume);
  const delayRef = useRef(settings.audioDelay);
  const repeatCountRef = useRef(settings.audioRepeatCount);
  const isMutedRef = useRef(isMuted);

  // Sync refs
  useEffect(() => { repeatModeRef.current = settings.audioRepeatMode; }, [settings.audioRepeatMode]);
  useEffect(() => { rangeStartRef.current = rangeStart; }, [rangeStart]);
  useEffect(() => { rangeEndRef.current = rangeEnd; }, [rangeEnd]);
  useEffect(() => { ayahsRef.current = currentSurahData?.ayahs || []; }, [currentSurahData]);
  useEffect(() => { surahRef.current = currentSurah; }, [currentSurah]);
  useEffect(() => { speedRef.current = settings.playbackSpeed; }, [settings.playbackSpeed]);
  useEffect(() => { volumeRef.current = settings.audioVolume; }, [settings.audioVolume]);
  useEffect(() => { delayRef.current = settings.audioDelay; }, [settings.audioDelay]);
  useEffect(() => { repeatCountRef.current = settings.audioRepeatCount; }, [settings.audioRepeatCount]);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);

  const isPlaying = useQuranStore(s => s.isPlaying);
  const currentPlayingAyah = useQuranStore(s => s.currentPlayingAyah);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
      }
      if (preloadRef.current) {
        preloadRef.current.src = '';
      }
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
      }
    };
  }, []);

  // Helper: clear media session
  const clearMediaSession = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'mediaSession' in navigator) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('stop', null);
      } catch {
        // ignore
      }
    }
  }, []);

  // Update media session with current ayah info
  const updateMediaSession = useCallback((ayahNum: number) => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const surahInfo = getSurahByNumber(surahRef.current);
    const name = surahInfo?.englishName || `Surah ${surahRef.current}`;

    navigator.mediaSession.metadata = new MediaMetadata({
      title: `${name} - Ayah ${ayahNum}`,
      artist: surahInfo?.name || name,
      album: 'Holy Quran',
    });

    navigator.mediaSession.setActionHandler('play', () => {
      if (audioRef.current) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
      }
    });
    navigator.mediaSession.setActionHandler('pause', () => {
      audioRef.current?.pause();
      setIsPlaying(false);
    });
  }, [setIsPlaying]);

  // Update media session playback state
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (audioRef.current) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
    }
  }, [isPlaying]);

  // Preload next ayah
  const preloadNext = useCallback(async (ayahNumberInSurah: number) => {
    const ayahs = ayahsRef.current;
    const idx = ayahs.findIndex(a => a.numberInSurah === ayahNumberInSurah);
    const nextAyah = ayahs[idx + 1];
    if (nextAyah) {
      const reciter = useQuranStore.getState().settings.selectedReciter;
      const cachedBlobUrl = await getCachedAudioBlobUrl(reciter, nextAyah.number);
      const url = cachedBlobUrl || `${CDN_BASE}/${reciter}/${nextAyah.number}.mp3`;
      if (preloadRef.current) {
        preloadRef.current.src = '';
      }
      preloadRef.current = new Audio(url);
      preloadRef.current.preload = 'auto';
    }
  }, []);

  // Internal stop function (not exposed — used by ended handlers)
  const internalStop = useCallback(() => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setIsPlaying(false);
    setCurrentPlayingAyah(null);
    setProgress(0);
    setCurrentTime(0);
    setDuration(0);
    setLoading(false);
    setError(null);
    setRepeatCounterState(0);
    setAudioRepeatCounter(0);
    setIsAudioStopped(true);
    clearMediaSession();
  }, [setIsPlaying, setCurrentPlayingAyah, setIsAudioStopped, setAudioRepeatCounter, clearMediaSession]);

  // Use a mutable variable outside React to break circular dependency
  const playFnRef = useRef<((n: number) => void) | null>(null);

  const playAyahByNumberInSurah = useCallback(async (ayahNumberInSurah: number) => {
    const ayahs = ayahsRef.current;
    const ayah = ayahs.find(a => a.numberInSurah === ayahNumberInSurah);
    if (!ayah) return;

    // Clear any pending delay timer
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }

    setLoading(true);
    setError(null);
    setIsAudioStopped(false);
    setCurrentPlayingAyah(ayahNumberInSurah);
    setIsPlaying(true);
    markVerseRead(surahRef.current, ayahNumberInSurah);
    markTodayRead();
    updateMediaSession(ayahNumberInSurah);

    // Stop existing audio
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.onerror = null;
    }

    const reciter = useQuranStore.getState().settings.selectedReciter;
    const speed = speedRef.current;
    const vol = isMutedRef.current ? 0 : volumeRef.current / 100;
    
    // Try cached audio first for offline playback
    let url: string;
    const cachedBlobUrl = await getCachedAudioBlobUrl(reciter, ayah.number);
    if (cachedBlobUrl) {
      url = cachedBlobUrl;
    } else {
      url = `${CDN_BASE}/${reciter}/${ayah.number}.mp3`;
    }
    
    const audio = new Audio(url);
    audio.volume = vol;
    audio.playbackRate = speed;
    audioRef.current = audio;

    audio.addEventListener('loadedmetadata', () => {
      setDuration(audio.duration);
      setLoading(false);
    }, { once: true });

    audio.addEventListener('timeupdate', () => {
      setCurrentTime(audio.currentTime);
      setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0);
    });

    audio.addEventListener('ended', () => {
      const mode = repeatModeRef.current;
      const rs = rangeStartRef.current;
      const re = rangeEndRef.current;
      const currentAyahs = ayahsRef.current;
      const idx = currentAyahs.findIndex(a => a.numberInSurah === ayahNumberInSurah);
      const repeatCount = repeatCountRef.current;
      const delay = delayRef.current;
      const currentCounter = useQuranStore.getState().audioRepeatCounter;

      // Handle repeat count
      if (mode === 'one' && (repeatCount > 0 || repeatCount === 0)) {
        const shouldRepeat = repeatCount === 0 || currentCounter < repeatCount - 1;
        if (shouldRepeat) {
          const newCount = currentCounter + 1;
          setRepeatCounterState(newCount);
          setAudioRepeatCounter(newCount);
          if (delay > 0) {
            delayTimerRef.current = setTimeout(() => playFnRef.current?.(ayahNumberInSurah), delay * 1000);
          } else {
            audio.currentTime = 0;
            audio.play().catch(() => {});
          }
          return;
        }
      }

      // Reset repeat counter when moving to next
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);

      const playWithDelay = (ayahNum: number) => {
        if (delay > 0) {
          delayTimerRef.current = setTimeout(() => playFnRef.current?.(ayahNum), delay * 1000);
        } else {
          playFnRef.current?.(ayahNum);
        }
      };

      // In range mode, check bounds
      if (mode === 'range' && rs !== null && re !== null) {
        if (ayahNumberInSurah < re) {
          playWithDelay(ayahNumberInSurah + 1);
        } else {
          playWithDelay(rs);
        }
        return;
      }

      if (idx < currentAyahs.length - 1) {
        playWithDelay(ayahNumberInSurah + 1);
      } else if (mode === 'all') {
        const nextSurah = surahRef.current + 1;
        if (nextSurah <= 114) {
          setCurrentSurah(nextSurah);
          setCurrentView('reader');
        } else {
          internalStop();
        }
      } else {
        internalStop();
      }
    });

    audio.addEventListener('error', () => {
      setLoading(false);
      // Check if we're offline — show helpful message
      if (!navigator.onLine) {
        setError('No internet connection. Download audio for offline use in the Download Center.');
      } else {
        setError('Failed to load audio');
      }
      const currentAyahs = ayahsRef.current;
      const idx = currentAyahs.findIndex(a => a.numberInSurah === ayahNumberInSurah);
      if (idx < currentAyahs.length - 1) {
        setTimeout(() => playFnRef.current?.(ayahNumberInSurah + 1), 300);
      } else {
        setIsPlaying(false);
        setCurrentPlayingAyah(null);
      }
    });

    audio.play().catch(() => {
      setLoading(false);
      setError('Playback blocked');
    });

    // Preload next
    preloadNext(ayahNumberInSurah);
  }, [setCurrentPlayingAyah, setIsPlaying, markVerseRead, markTodayRead, setCurrentSurah, setCurrentView, preloadNext, updateMediaSession, setIsAudioStopped, setAudioRepeatCounter, internalStop]);

  // Keep playFnRef updated
  useEffect(() => { playFnRef.current = playAyahByNumberInSurah; });

  // Auto-play when surah changes during 'repeat all' mode
  useEffect(() => {
    if (isPlaying && currentSurahData?.ayahs?.length && repeatModeRef.current === 'all') {
      const t = setTimeout(() => {
        playFnRef.current?.(1);
      }, 500);
      return () => clearTimeout(t);
    }
  }, [currentSurah, isPlaying, currentSurahData?.ayahs?.length]);

  const play = useCallback((ayahNumberInSurah?: number) => {
    if (ayahNumberInSurah !== undefined) {
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);
      playAyahByNumberInSurah(ayahNumberInSurah);
    } else if (currentPlayingAyah) {
      if (audioRef.current) {
        audioRef.current.play().catch(() => {});
        setIsPlaying(true);
        updateMediaSession(currentPlayingAyah);
      } else {
        playAyahByNumberInSurah(currentPlayingAyah);
      }
    } else {
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);
      playAyahByNumberInSurah(1);
    }
  }, [playAyahByNumberInSurah, currentPlayingAyah, setIsPlaying, updateMediaSession, setAudioRepeatCounter]);

  const pause = useCallback(() => {
    if (delayTimerRef.current) {
      clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    audioRef.current?.pause();
    setIsPlaying(false);
  }, [setIsPlaying]);

  const resume = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else if (currentPlayingAyah) {
      playAyahByNumberInSurah(currentPlayingAyah);
    }
  }, [currentPlayingAyah, playAyahByNumberInSurah, setIsPlaying]);

  const stop = useCallback(() => {
    internalStop();
  }, [internalStop]);

  const next = useCallback(() => {
    const ayahs = ayahsRef.current;
    const idx = currentPlayingAyah
      ? ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah)
      : -1;
    if (idx < ayahs.length - 1) {
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);
      playAyahByNumberInSurah(ayahs[idx + 1].numberInSurah);
    }
  }, [currentPlayingAyah, playAyahByNumberInSurah, setAudioRepeatCounter]);

  const prev = useCallback(() => {
    if (audioRef.current && audioRef.current.currentTime > 3) {
      audioRef.current.currentTime = 0;
      return;
    }
    const ayahs = ayahsRef.current;
    const idx = currentPlayingAyah
      ? ayahs.findIndex(a => a.numberInSurah === currentPlayingAyah)
      : 1;
    if (idx > 0) {
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);
      playAyahByNumberInSurah(ayahs[idx - 1].numberInSurah);
    } else {
      playAyahByNumberInSurah(1);
    }
  }, [currentPlayingAyah, playAyahByNumberInSurah, setAudioRepeatCounter]);

  const seek = useCallback((percent: number) => {
    if (audioRef.current && duration) {
      audioRef.current.currentTime = (percent / 100) * duration;
      setCurrentTime(audioRef.current.currentTime);
      setProgress(percent);
    }
  }, [duration]);

  const setVolume = useCallback((v: number) => {
    updateSettings({ audioVolume: v });
    if (audioRef.current) {
      audioRef.current.volume = v / 100;
    }
    setIsMuted(v === 0);
  }, [updateSettings]);

  const toggleMute = useCallback(() => {
    if (isMuted) {
      const v = settings.audioVolume || 80;
      setIsMuted(false);
      if (audioRef.current) audioRef.current.volume = v / 100;
    } else {
      setIsMuted(true);
      if (audioRef.current) audioRef.current.volume = 0;
    }
  }, [isMuted, settings.audioVolume]);

  const setRepeatMode = useCallback((mode: RepeatMode) => {
    updateSettings({ audioRepeatMode: mode });
    if (mode !== 'range') {
      setRangeStartState(null);
      setRangeEndState(null);
    }
    setRepeatCounterState(0);
    setAudioRepeatCounter(0);
  }, [updateSettings, setAudioRepeatCounter]);

  const setPlaybackSpeed = useCallback((speed: number) => {
    updateSettings({ playbackSpeed: speed });
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [updateSettings]);

  const setRange = useCallback((start: number | null, end: number | null) => {
    setRangeStartState(start);
    setRangeEndState(end);
    if (start !== null && end !== null) {
      updateSettings({ audioRepeatMode: 'range' });
    }
  }, [updateSettings]);

  const setAudioDelay = useCallback((delay: number) => {
    updateSettings({ audioDelay: delay });
  }, [updateSettings]);

  const setAudioRepeatCountFn = useCallback((count: number) => {
    updateSettings({ audioRepeatCount: count });
    setRepeatCounterState(0);
    setAudioRepeatCounter(0);
  }, [updateSettings, setAudioRepeatCounter]);

  const playFromReader = useCallback((surahNum: number, ayahNumberInSurah: number, _absoluteAyahNumber: number) => {
    if (surahNum !== surahRef.current) {
      setCurrentSurah(surahNum);
      setTimeout(() => playFnRef.current?.(ayahNumberInSurah), 800);
    } else {
      setRepeatCounterState(0);
      setAudioRepeatCounter(0);
      playAyahByNumberInSurah(ayahNumberInSurah);
    }
  }, [playAyahByNumberInSurah, setCurrentSurah, setAudioRepeatCounter]);

  const playSurah = useCallback(() => {
    setRepeatCounterState(0);
    setAudioRepeatCounter(0);
    playAyahByNumberInSurah(1);
  }, [playAyahByNumberInSurah, setAudioRepeatCounter]);

  const surahInfo = getSurahByNumber(currentSurah);
  const currentAyahData = (currentSurahData?.ayahs || []).find(a => a.numberInSurah === currentPlayingAyah) ?? null;
  const totalAyahs = surahInfo?.numberOfAyahs || 0;

  return {
    isPlaying,
    loading,
    progress,
    currentTime,
    duration,
    currentAyahNum: currentPlayingAyah,
    currentSurahNum: currentSurah,
    repeatMode: settings.audioRepeatMode,
    volume: settings.audioVolume,
    isMuted,
    playbackSpeed: settings.playbackSpeed,
    rangeStart,
    rangeEnd,
    error,
    audioDelay: settings.audioDelay,
    audioRepeatCount: settings.audioRepeatCount,
    repeatCounter,
    surahInfo,
    currentAyahData,
    totalAyahs,
    play,
    pause,
    resume,
    stop,
    next,
    prev,
    seek,
    setVolume,
    toggleMute,
    setRepeatMode,
    setPlaybackSpeed,
    setRange,
    setAudioDelay,
    setAudioRepeatCount: setAudioRepeatCountFn,
    playFromReader,
    playSurah,
  };
}

export function formatAudioTime(t: number): string {
  if (!t || !isFinite(t)) return '0:00';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}