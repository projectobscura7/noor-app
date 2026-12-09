/**
 * Quran store navigation/playback regression tests.
 *
 * Zustand's persist middleware touches localStorage during module init, so the
 * storage stub is installed in `vi.hoisted` before the store import runs.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SurahData } from '@/lib/quran-types';

vi.hoisted(() => {
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, String(value));
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
    clear: () => {
      values.clear();
    },
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() {
      return values.size;
    },
  };
  (globalThis as unknown as { localStorage: typeof storage }).localStorage = storage;
  // zustand's default storage reads `window.localStorage`; give the Node test
  // environment a window so the persist mutator (and its migrate hook) attaches.
  (globalThis as unknown as { window: { localStorage: typeof storage } }).window = { localStorage: storage };
});

import { useQuranStore } from '@/stores/useQuranStore';

function surahData(number: number): SurahData {
  return {
    number,
    name: `سورة ${number}`,
    englishName: `Surah ${number}`,
    englishNameTranslation: `Surah ${number}`,
    numberOfAyahs: 7,
    revelationType: 'Meccan',
    ayahs: [],
  };
}

describe('useQuranStore playback reset', () => {
  beforeEach(() => {
    useQuranStore.setState({
      currentSurah: 2,
      currentSurahData: surahData(2),
      translationData: surahData(2),
      isPlaying: true,
      currentPlayingAyah: 5,
      isAudioStopped: true,
      audioRepeatCounter: 2,
      pendingScrollAyah: { surah: 2, ayah: 5 },
    });
  });

  it('clears per-surah data and playback when switching to another surah', () => {
    useQuranStore.getState().setCurrentSurah(3);

    const state = useQuranStore.getState();
    expect(state.currentSurah).toBe(3);
    expect(state.currentSurahData).toBeNull();
    expect(state.translationData).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(state.currentPlayingAyah).toBeNull();
    expect(state.isAudioStopped).toBe(false);
    expect(state.audioRepeatCounter).toBe(0);
    expect(state.pendingScrollAyah).toBeNull();
  });

  it('keeps live data and playback when re-selecting the same surah', () => {
    useQuranStore.getState().setCurrentSurah(2);

    const state = useQuranStore.getState();
    expect(state.currentSurah).toBe(2);
    expect(state.currentSurahData).toEqual(surahData(2));
    expect(state.translationData).toEqual(surahData(2));
    expect(state.isPlaying).toBe(true);
    expect(state.currentPlayingAyah).toBe(5);
    expect(state.pendingScrollAyah).toEqual({ surah: 2, ayah: 5 });
  });

  it('resetPlayback clears reader/audio state but keeps the current surah', () => {
    useQuranStore.getState().resetPlayback();

    const state = useQuranStore.getState();
    expect(state.currentSurah).toBe(2);
    expect(state.currentSurahData).toBeNull();
    expect(state.translationData).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(state.currentPlayingAyah).toBeNull();
    expect(state.isAudioStopped).toBe(false);
    expect(state.audioRepeatCounter).toBe(0);
    expect(state.pendingScrollAyah).toBeNull();
  });

  it('sets and clears the pending scroll target', () => {
    useQuranStore.getState().setPendingScrollAyah({ surah: 4, ayah: 12 });
    expect(useQuranStore.getState().pendingScrollAyah).toEqual({ surah: 4, ayah: 12 });

    useQuranStore.getState().clearPendingScrollAyah();
    expect(useQuranStore.getState().pendingScrollAyah).toBeNull();
  });
});

describe('useQuranStore resetUserData', () => {
  it('clears user data and leaves nothing playing', () => {
    useQuranStore.setState({
      bookmarks: [{
        id: 'b1',
        surahNumber: 2,
        ayahNumber: 255,
        createdAt: '2026-01-01T00:00:00.000Z',
      }],
      readVerses: ['2:255'],
      readDates: ['2026-01-01'],
      lastReadSurah: 2,
      lastReadAyah: 255,
      currentSurahData: surahData(2),
      translationData: surahData(2),
      isPlaying: true,
      currentPlayingAyah: 255,
      pendingScrollAyah: { surah: 2, ayah: 255 },
    });

    useQuranStore.getState().resetUserData();

    const state = useQuranStore.getState();
    expect(state.bookmarks).toEqual([]);
    expect(state.readVerses).toEqual([]);
    expect(state.readDates).toEqual([]);
    expect(state.lastReadSurah).toBeNull();
    expect(state.lastReadAyah).toBeNull();
    expect(state.currentSurahData).toBeNull();
    expect(state.translationData).toBeNull();
    expect(state.isPlaying).toBe(false);
    expect(state.currentPlayingAyah).toBeNull();
    expect(state.pendingScrollAyah).toBeNull();
  });
});

describe('useQuranStore persistence migration (v2→v3)', () => {
  type PersistedSettings = { settings: { selectedWordByWordLang: string } };

  it('maps legacy word-by-word edition ids to supported language codes', () => {
    const migrate = useQuranStore.persist.getOptions().migrate;
    expect(migrate).toBeDefined();

    const cases = [
      ['en.word', 'en'],
      ['ur.jalandhry', 'ur'],
      ['tr.diyanet', 'tr'],
      ['id.indonesian', 'id'],
      ['fr.hamidullah', 'en'],
      ['az.musayev', 'en'],
      ['az.mammadaliyev', 'en'],
    ] as const;

    for (const [legacy, expected] of cases) {
      const migrated = migrate!(
        { settings: { selectedWordByWordLang: legacy } },
        2
      ) as PersistedSettings;
      expect(migrated.settings.selectedWordByWordLang).toBe(expected);
    }
  });

  it('keeps an already-supported v3 value', () => {
    const migrate = useQuranStore.persist.getOptions().migrate!;
    const migrated = migrate(
      { settings: { selectedWordByWordLang: 'ur' } },
      2
    ) as PersistedSettings;
    expect(migrated.settings.selectedWordByWordLang).toBe('ur');
  });
});
