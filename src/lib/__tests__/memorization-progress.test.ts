import { describe, expect, it } from 'vitest';
import {
  clearSurahProgress,
  completedAyahsFor,
  emptyProgress,
  loadMemorizationProgress,
  markAyahComplete,
  parseProgress,
  saveMemorizationProgress,
  summarizeMemorization,
} from '@/lib/memorization-progress';

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  } as Storage;
}

describe('parseProgress', () => {
  it('returns empty for missing, corrupt or older payloads', () => {
    expect(parseProgress(null)).toEqual(emptyProgress());
    expect(parseProgress('not json')).toEqual(emptyProgress());
    expect(parseProgress(JSON.stringify({ version: 2, surahs: {} }))).toEqual(emptyProgress());
  });

  it('drops out-of-range surahs, invalid ayahs and duplicates', () => {
    const parsed = parseProgress(
      JSON.stringify({
        version: 1,
        surahs: {
          '1': { completed: [3, 1, 3, -2, 0, 2.5], updatedAt: '2026-01-01T00:00:00.000Z' },
          '0': { completed: [1] },
          '115': { completed: [1] },
          '2': { completed: [] },
          x: { completed: [1] },
          '3': { completed: 'nope' },
        },
      })
    );

    expect(parsed.surahs['1']?.completed).toEqual([1, 3]);
    expect(parsed.surahs['0']).toBeUndefined();
    expect(parsed.surahs['115']).toBeUndefined();
    expect(parsed.surahs['2']).toBeUndefined();
    expect(parsed.surahs['3']).toBeUndefined();
  });
});

describe('markAyahComplete', () => {
  it('adds a sorted unique ayah and is idempotent', () => {
    const first = markAyahComplete(emptyProgress(), 1, 3, new Date('2026-01-01T10:00:00Z'));
    const second = markAyahComplete(first, 1, 1, new Date('2026-01-01T11:00:00Z'));

    expect(completedAyahsFor(second, 1)).toEqual([1, 3]);
    expect(second.surahs['1']?.updatedAt).toBe('2026-01-01T11:00:00.000Z');
    expect(markAyahComplete(second, 1, 1)).toBe(second);
  });

  it('clears one surah without touching the others', () => {
    let progress = markAyahComplete(emptyProgress(), 1, 1);
    progress = markAyahComplete(progress, 2, 255);

    const cleared = clearSurahProgress(progress, 1);
    expect(completedAyahsFor(cleared, 1)).toEqual([]);
    expect(completedAyahsFor(cleared, 2)).toEqual([255]);
  });
});

describe('summarizeMemorization', () => {
  it('aggregates ayahs, touched surahs and completed surahs', () => {
    let progress = emptyProgress();
    for (const ayah of [1, 2, 3]) progress = markAyahComplete(progress, 1, ayah);

    // Al-Fatihah has seven ayahs, so three is not complete.
    expect(summarizeMemorization(progress)).toEqual({
      totalAyahs: 3,
      surahsTouched: 1,
      completedSurahs: 0,
    });

    // Al-Kawthar (108) has three ayahs: completing all marks the surah done.
    for (const ayah of [1, 2, 3]) progress = markAyahComplete(progress, 108, ayah);
    expect(summarizeMemorization(progress)).toEqual({
      totalAyahs: 6,
      surahsTouched: 2,
      completedSurahs: 1,
    });
  });

  it('returns zeroes for empty progress', () => {
    expect(summarizeMemorization(emptyProgress())).toEqual({
      totalAyahs: 0,
      surahsTouched: 0,
      completedSurahs: 0,
    });
  });
});

describe('storage', () => {
  it('round-trips through a Storage implementation', () => {
    const storage = memoryStorage();
    const progress = markAyahComplete(emptyProgress(), 7, 4);
    saveMemorizationProgress(progress, storage);
    expect(loadMemorizationProgress(storage)).toEqual(progress);
  });

  it('never throws when storage is unavailable', () => {
    expect(loadMemorizationProgress(undefined)).toEqual(emptyProgress());
    expect(() => saveMemorizationProgress(emptyProgress(), undefined)).not.toThrow();
  });
});
