import { describe, expect, it } from 'vitest';
import {
  clampProgress,
  formatPlaybackTime,
  nextDhikrIndex,
  previousDhikrIndex,
  resolveDhikrEndedAction,
  resumePosition,
  sleepRemainingSeconds,
} from '@/lib/dhikr-playback';

describe('Dhikr playback helpers', () => {
  it('resolves repeat and autoplay end states', () => {
    expect(
      resolveDhikrEndedAction({
        repeatMode: 'one',
        autoplayNext: false,
        index: 0,
        total: 3,
      })
    ).toEqual({ type: 'restart' });

    expect(
      resolveDhikrEndedAction({
        repeatMode: 'all',
        autoplayNext: false,
        index: 2,
        total: 3,
      })
    ).toEqual({ type: 'play', index: 0 });

    expect(
      resolveDhikrEndedAction({
        repeatMode: 'off',
        autoplayNext: true,
        index: 0,
        total: 3,
      })
    ).toEqual({ type: 'play', index: 1 });

    expect(
      resolveDhikrEndedAction({
        repeatMode: 'off',
        autoplayNext: true,
        index: 2,
        total: 3,
      })
    ).toEqual({ type: 'stop' });

    expect(
      resolveDhikrEndedAction({
        repeatMode: 'off',
        autoplayNext: false,
        index: 0,
        total: 3,
      })
    ).toEqual({ type: 'stop' });

    expect(
      resolveDhikrEndedAction({
        repeatMode: 'off',
        autoplayNext: true,
        index: 0,
        total: 0,
      })
    ).toEqual({ type: 'stop' });
  });

  it('computes next and previous indexes', () => {
    expect(nextDhikrIndex(1, 3, false)).toBe(2);
    expect(nextDhikrIndex(2, 3, false)).toBeNull();
    expect(nextDhikrIndex(2, 3, true)).toBe(0);
    expect(nextDhikrIndex(0, 0, true)).toBeNull();
    expect(previousDhikrIndex(2)).toBe(1);
    expect(previousDhikrIndex(0)).toBe(0);
  });

  it('only resumes when the saved position is meaningfully inside the track', () => {
    expect(resumePosition(undefined, 100)).toBe(0);
    expect(
      resumePosition(
        { positionSec: 2, durationSec: 100, updatedAt: '2026-01-01T00:00:00.000Z' },
        100
      )
    ).toBe(0);
    expect(
      resumePosition(
        { positionSec: 98, durationSec: 100, updatedAt: '2026-01-01T00:00:00.000Z' },
        100
      )
    ).toBe(0);
    expect(
      resumePosition(
        { positionSec: 42, durationSec: 100, updatedAt: '2026-01-01T00:00:00.000Z' },
        100
      )
    ).toBe(42);
  });

  it('clamps progress and formats time', () => {
    expect(clampProgress(120, 60)).toEqual({ positionSec: 60, durationSec: 60 });
    expect(clampProgress(-2, 60)).toEqual({ positionSec: 0, durationSec: 60 });
    expect(clampProgress(10, 0)).toEqual({ positionSec: 10, durationSec: 0 });
    expect(formatPlaybackTime(0)).toBe('0:00');
    expect(formatPlaybackTime(65)).toBe('1:05');
    expect(formatPlaybackTime(Number.NaN)).toBe('0:00');
  });

  it('computes sleep timer remaining seconds', () => {
    expect(sleepRemainingSeconds(null)).toBeNull();
    expect(sleepRemainingSeconds(10_000, 8_000)).toBe(2);
    expect(sleepRemainingSeconds(10_000, 12_000)).toBe(0);
  });
});
