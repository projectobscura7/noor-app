import type { DhikrRepeatMode } from '@/lib/dhikr-config';
import type { DhikrProgressEntry } from '@/stores/useDhikrStore';

export interface DhikrQueueItem {
  id: string;
  title: string;
}

export type DhikrEndedAction =
  | { type: 'restart' }
  | { type: 'play'; index: number }
  | { type: 'stop' };

export function resolveDhikrEndedAction(options: {
  repeatMode: DhikrRepeatMode;
  autoplayNext: boolean;
  index: number;
  total: number;
}): DhikrEndedAction {
  const { repeatMode, autoplayNext, index, total } = options;
  if (repeatMode === 'one') return { type: 'restart' };
  if (total <= 0) return { type: 'stop' };
  if (repeatMode === 'all') {
    return { type: 'play', index: (index + 1) % total };
  }
  if (autoplayNext && index + 1 < total) {
    return { type: 'play', index: index + 1 };
  }
  return { type: 'stop' };
}

export function nextDhikrIndex(
  index: number,
  total: number,
  wrap: boolean
): number | null {
  if (total <= 0) return null;
  if (index + 1 < total) return index + 1;
  return wrap ? 0 : null;
}

export function previousDhikrIndex(index: number): number {
  return Math.max(0, index - 1);
}

/** Resume only when the saved position is meaningfully inside the track. */
export function resumePosition(
  entry: DhikrProgressEntry | undefined,
  durationSec: number,
  minSeconds = 3,
  endMarginSeconds = 3
): number {
  if (!entry) return 0;
  if (entry.positionSec <= minSeconds) return 0;
  if (durationSec > 0 && durationSec - entry.positionSec <= endMarginSeconds) {
    return 0;
  }
  return entry.positionSec;
}

export function clampProgress(
  positionSec: number,
  durationSec: number
): { positionSec: number; durationSec: number } {
  const duration = Number.isFinite(durationSec) ? Math.max(0, Math.floor(durationSec)) : 0;
  const position = Number.isFinite(positionSec)
    ? Math.max(0, Math.floor(positionSec))
    : 0;
  return {
    positionSec: duration > 0 ? Math.min(position, duration) : position,
    durationSec: duration,
  };
}

export function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

export function sleepRemainingSeconds(
  endsAt: number | null,
  now = Date.now()
): number | null {
  if (endsAt === null) return null;
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}
