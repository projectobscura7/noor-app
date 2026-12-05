'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DHIKR_PROGRESS_SAVE_INTERVAL_MS,
  DHIKR_RESUME_END_MARGIN_SECONDS,
  DHIKR_RESUME_MIN_SECONDS,
  type DhikrRepeatMode,
} from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import {
  nextDhikrIndex,
  previousDhikrIndex,
  resolveDhikrEndedAction,
  resumePosition,
} from '@/lib/dhikr-playback';
import {
  buildDhikrMediaMetadata,
  supportsMediaSession,
} from '@/lib/dhikr-media-session';
import { useDhikrStore } from '@/stores/useDhikrStore';

const MEDIA_ACTIONS = [
  'play',
  'pause',
  'stop',
  'previoustrack',
  'nexttrack',
  'seekbackward',
  'seekforward',
  'seekto',
] as const;

interface UseDhikrPlayerOptions {
  onAudioError?: () => void;
  onSleepExpired?: () => void;
}

export function useDhikrPlayer(options: UseDhikrPlayerOptions = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [current, setCurrent] = useState<DhikrLibraryItem | null>(null);
  const [queue, setQueue] = useState<DhikrLibraryItem[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [sleepEndsAt, setSleepEndsAt] = useState<number | null>(null);
  const [sleepAtTrackEnd, setSleepAtTrackEnd] = useState(false);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);

  const currentRef = useRef<DhikrLibraryItem | null>(null);
  const queueRef = useRef<DhikrLibraryItem[]>([]);
  const pendingSeekRef = useRef(0);
  const lastUiUpdateRef = useRef(0);
  const lastProgressSaveRef = useRef(0);
  const lastPositionStateRef = useRef(0);
  const onAudioErrorRef = useRef(options.onAudioError);
  const onSleepExpiredRef = useRef(options.onSleepExpired);
  onAudioErrorRef.current = options.onAudioError;
  onSleepExpiredRef.current = options.onSleepExpired;

  const settings = useDhikrStore((state) => state.settings);
  const updatePlaybackSettings = useDhikrStore(
    (state) => state.updatePlaybackSettings
  );

  const saveProgress = useCallback((force = false) => {
    const audio = audioRef.current;
    const item = currentRef.current;
    if (!audio || !item || !Number.isFinite(audio.duration) || audio.duration <= 0) {
      return;
    }
    if (!force && Date.now() - lastProgressSaveRef.current < DHIKR_PROGRESS_SAVE_INTERVAL_MS) {
      return;
    }
    lastProgressSaveRef.current = Date.now();
    useDhikrStore
      .getState()
      .setProgress(item.id, audio.currentTime, audio.duration);
  }, []);

  const updatePositionState = useCallback(() => {
    if (!supportsMediaSession()) return;
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
    const now = Date.now();
    if (now - lastPositionStateRef.current < 1_000) return;
    lastPositionStateRef.current = now;
    try {
      navigator.mediaSession.setPositionState({
        duration: audio.duration,
        playbackRate: audio.playbackRate || 1,
        position: Math.min(audio.currentTime, audio.duration),
      });
    } catch {
      // Some browsers reject transient states; ignore.
    }
  }, []);

  const applyMediaSession = useCallback((item: DhikrLibraryItem) => {
    if (!supportsMediaSession()) return;
    try {
      const metadata = buildDhikrMediaMetadata(item);
      navigator.mediaSession.metadata = new MediaMetadata(metadata);
    } catch {
      // MediaMetadata can be unavailable in older browsers.
    }
  }, []);

  const setPlaybackState = useCallback((state: MediaSessionPlaybackState) => {
    if (!supportsMediaSession()) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // ignore
    }
  }, []);

  const clearMediaSession = useCallback(() => {
    if (!supportsMediaSession()) return;
    try {
      for (const action of MEDIA_ACTIONS) {
        navigator.mediaSession.setActionHandler(action, null);
      }
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    } catch {
      // ignore
    }
  }, []);

  const clearMediaSessionTrack = useCallback(() => {
    if (!supportsMediaSession()) return;
    try {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
    } catch {
      // ignore
    }
  }, []);

  const startItem = useCallback(
    (item: DhikrLibraryItem, nextQueue?: DhikrLibraryItem[]) => {
      const audio = audioRef.current;
      if (!audio || !item.mediaUrl) return;

      saveProgress(true);
      if (nextQueue) {
        queueRef.current = nextQueue;
        setQueue(nextQueue);
      }
      currentRef.current = item;
      setCurrent(item);

      const entry = useDhikrStore.getState().progress[item.id];
      pendingSeekRef.current = resumePosition(
        entry,
        entry?.durationSec ?? 0,
        DHIKR_RESUME_MIN_SECONDS,
        DHIKR_RESUME_END_MARGIN_SECONDS
      );
      lastProgressSaveRef.current = 0;
      lastPositionStateRef.current = 0;
      setCurrentTime(pendingSeekRef.current);
      setDuration(entry?.durationSec ?? 0);

      audio.src = item.mediaUrl;
      audio.currentTime = 0;
      audio.playbackRate = useDhikrStore.getState().settings.rate;
      applyMediaSession(item);
      void audio
        .play()
        .catch(() => {
          setIsPlaying(false);
          onAudioErrorRef.current?.();
        });
    },
    [applyMediaSession, saveProgress]
  );

  const toggleItem = useCallback(
    (item: DhikrLibraryItem, nextQueue: DhikrLibraryItem[]) => {
      const audio = audioRef.current;
      if (!audio || !item.mediaUrl) return;

      if (currentRef.current?.id === item.id) {
        if (audio.paused) {
          void audio.play().catch(() => onAudioErrorRef.current?.());
        } else {
          audio.pause();
        }
        return;
      }
      startItem(item, nextQueue);
    },
    [startItem]
  );

  const pause = useCallback(() => {
    audioRef.current?.pause();
  }, []);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    if (audio.paused) {
      void audio.play().catch(() => onAudioErrorRef.current?.());
    } else {
      audio.pause();
    }
  }, []);

  const play = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    void audio.play().catch(() => onAudioErrorRef.current?.());
  }, []);

  const seek = useCallback(
    (seconds: number) => {
      const audio = audioRef.current;
      if (!audio || !Number.isFinite(audio.duration) || audio.duration <= 0) return;
      const next = Math.max(0, Math.min(seconds, audio.duration));
      audio.currentTime = next;
      setCurrentTime(next);
      saveProgress(true);
      updatePositionState();
    },
    [saveProgress, updatePositionState]
  );

  const startOver = useCallback(() => seek(0), [seek]);

  const playAt = useCallback(
    (index: number) => {
      const item = queueRef.current[index];
      if (item) startItem(item);
    },
    [startItem]
  );

  const next = useCallback(() => {
    const item = currentRef.current;
    if (!item) return;
    const index = queueRef.current.findIndex((entry) => entry.id === item.id);
    const target = nextDhikrIndex(
      index,
      queueRef.current.length,
      useDhikrStore.getState().settings.repeatMode === 'all'
    );
    if (target !== null) playAt(target);
  }, [playAt]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.currentTime > 3) {
      seek(0);
      return;
    }
    const item = currentRef.current;
    if (!item) return;
    const index = queueRef.current.findIndex((entry) => entry.id === item.id);
    if (index > 0) {
      playAt(previousDhikrIndex(index));
    } else {
      seek(0);
    }
  }, [playAt, seek]);

  const stop = useCallback(() => {
    const audio = audioRef.current;
    saveProgress(true);
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    currentRef.current = null;
    setCurrent(null);
    setCurrentTime(0);
    setDuration(0);
    setIsPlaying(false);
    clearMediaSessionTrack();
  }, [clearMediaSessionTrack, saveProgress]);

  const setRate = useCallback(
    (rate: number) => {
      updatePlaybackSettings({ rate });
      const audio = audioRef.current;
      if (audio) audio.playbackRate = rate;
    },
    [updatePlaybackSettings]
  );

  const setRepeatMode = useCallback(
    (repeatMode: DhikrRepeatMode) => updatePlaybackSettings({ repeatMode }),
    [updatePlaybackSettings]
  );

  const setAutoplayNext = useCallback(
    (autoplayNext: boolean) => updatePlaybackSettings({ autoplayNext }),
    [updatePlaybackSettings]
  );

  const setSleepTimer = useCallback((minutes: number | 'end' | null) => {
    if (minutes === 'end') {
      setSleepAtTrackEnd(true);
      setSleepEndsAt(null);
      setSleepRemainingSec(null);
      return;
    }
    setSleepAtTrackEnd(false);
    if (minutes === null) {
      setSleepEndsAt(null);
      setSleepRemainingSec(null);
      return;
    }
    setSleepEndsAt(Date.now() + minutes * 60_000);
  }, []);

  const handleLoadedMetadata = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
    setDuration(nextDuration);
    if (pendingSeekRef.current > 0 && nextDuration > 0) {
      audio.currentTime = Math.min(pendingSeekRef.current, nextDuration);
      setCurrentTime(audio.currentTime);
    }
    pendingSeekRef.current = 0;
    updatePositionState();
  }, [updatePositionState]);

  const handleTimeUpdate = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const now = Date.now();
    if (now - lastUiUpdateRef.current >= 250) {
      lastUiUpdateRef.current = now;
      setCurrentTime(audio.currentTime);
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    }
    saveProgress();
    updatePositionState();
  }, [saveProgress, updatePositionState]);

  const handlePlay = useCallback(() => {
    setIsPlaying(true);
    setPlaybackState('playing');
  }, [setPlaybackState]);

  const handlePause = useCallback(() => {
    setIsPlaying(false);
    setPlaybackState('paused');
    saveProgress(true);
  }, [saveProgress, setPlaybackState]);

  const handleEnded = useCallback(() => {
    const audio = audioRef.current;
    const item = currentRef.current;
    if (audio && item) {
      useDhikrStore.getState().clearProgress(item.id);
    }
    setIsPlaying(false);

    if (sleepAtTrackEnd) {
      setSleepAtTrackEnd(false);
      setPlaybackState('none');
      return;
    }

    const index = item
      ? queueRef.current.findIndex((entry) => entry.id === item.id)
      : -1;
    const action = resolveDhikrEndedAction({
      ...useDhikrStore.getState().settings,
      index,
      total: queueRef.current.length,
    });

    if (action.type === 'restart') {
      const target = audioRef.current;
      if (target) {
        target.currentTime = 0;
        setCurrentTime(0);
        void target.play().catch(() => onAudioErrorRef.current?.());
      }
      return;
    }
    if (action.type === 'play') {
      playAt(action.index);
      return;
    }
    if (audioRef.current) audioRef.current.currentTime = 0;
    setCurrentTime(0);
    setPlaybackState('none');
  }, [playAt, setPlaybackState, sleepAtTrackEnd]);

  const handleError = useCallback(() => {
    setIsPlaying(false);
    onAudioErrorRef.current?.();
  }, []);

  // Sleep timer countdown and pause at expiry.
  useEffect(() => {
    if (sleepEndsAt === null) {
      setSleepRemainingSec(null);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((sleepEndsAt - Date.now()) / 1000));
      setSleepRemainingSec(remaining);
      if (remaining <= 0) {
        audioRef.current?.pause();
        setSleepEndsAt(null);
        setSleepRemainingSec(null);
        onSleepExpiredRef.current?.();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [sleepEndsAt]);

  // Keep Media Session action handlers pointed at the latest callbacks.
  const actionsRef = useRef({ play, pause, stop, previous, next, seek });
  actionsRef.current = { play, pause, stop, previous, next, seek };

  useEffect(() => {
    if (!supportsMediaSession()) return;
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      ['play', () => actionsRef.current.play()],
      ['pause', () => actionsRef.current.pause()],
      ['stop', () => actionsRef.current.stop()],
      ['previoustrack', () => actionsRef.current.previous()],
      ['nexttrack', () => actionsRef.current.next()],
      [
        'seekbackward',
        (details) =>
          actionsRef.current.seek(
            (audioRef.current?.currentTime ?? 0) - (details.seekOffset ?? 10)
          ),
      ],
      [
        'seekforward',
        (details) =>
          actionsRef.current.seek(
            (audioRef.current?.currentTime ?? 0) + (details.seekOffset ?? 10)
          ),
      ],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            actionsRef.current.seek(details.seekTime);
          }
        },
      ],
    ];
    try {
      for (const [action, handler] of handlers) {
        navigator.mediaSession.setActionHandler(action, handler);
      }
    } catch {
      // unsupported action in this browser
    }
    return () => clearMediaSession();
  }, [clearMediaSession]);

  // Flush the current position when the view unmounts.
  useEffect(
    () => () => {
      saveProgress(true);
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      clearMediaSession();
    },
    [clearMediaSession, saveProgress]
  );

  return {
    audioRef,
    current,
    queue,
    isPlaying,
    currentTime,
    duration,
    sleepEndsAt,
    sleepRemainingSec,
    sleepAtTrackEnd,
    settings,
    toggleItem,
    startItem,
    toggle,
    pause,
    seek,
    startOver,
    next,
    previous,
    stop,
    setRate,
    setRepeatMode,
    setAutoplayNext,
    setSleepTimer,
    audioHandlers: {
      onLoadedMetadata: handleLoadedMetadata,
      onTimeUpdate: handleTimeUpdate,
      onPlay: handlePlay,
      onPause: handlePause,
      onEnded: handleEnded,
      onError: handleError,
    },
  };
}
