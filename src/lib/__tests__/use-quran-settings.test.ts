// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useQuranSettings } from '@/lib/use-quran-settings';
import { useQuranStore } from '@/stores/useQuranStore';

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  useQuranStore.setState((state) => ({
    settings: {
      ...state.settings,
      arabicFontSize: 28,
      translationFontSize: 16,
      readingMode: 'both',
      showTranslations: true,
      showWordByWord: false,
      showTajweed: false,
      autoScroll: false,
      selectedTranslations: ['en.sahih'],
      selectedReciter: 'ar.alafasy',
      repeatMode: 'off',
      repeatCount: 3,
    },
  }));
});

describe('useQuranSettings', () => {
  it('projects the Quran store settings into the flat shape', () => {
    const { result } = renderHook(() => useQuranSettings());
    expect(result.current.quranSettings).toEqual({
      arabicFontSize: 28,
      translationFontSize: 16,
      readingMode: 'both',
      showTranslations: true,
      showWordByWord: false,
      showTajweed: false,
      autoScroll: false,
      selectedTranslations: ['en.sahih'],
      selectedReciter: 'ar.alafasy',
      repeatMode: 'off',
      repeatCount: 3,
    });
  });

  it('writes partial updates through to the store', () => {
    const { result } = renderHook(() => useQuranSettings());

    act(() => {
      result.current.updateQuranSettings({ arabicFontSize: 34, repeatMode: 'each' });
    });

    expect(useQuranStore.getState().settings.arabicFontSize).toBe(34);
    expect(useQuranStore.getState().settings.repeatMode).toBe('each');
    expect(result.current.quranSettings.arabicFontSize).toBe(34);
    // Unspecified fields survive the partial update.
    expect(result.current.quranSettings.selectedReciter).toBe('ar.alafasy');
  });

  it('exposes a stable getter for AudioPlayer callbacks', () => {
    const { result } = renderHook(() => useQuranSettings());
    expect(result.current.getQuranSettings()).toEqual({
      repeatMode: 'off',
      repeatCount: 3,
      selectedReciter: 'ar.alafasy',
      autoScroll: false,
    });

    act(() => {
      result.current.updateQuranSettings({ repeatCount: 5, autoScroll: true });
    });

    // The callback reads the latest ref, not a stale closure.
    expect(result.current.getQuranSettings()).toEqual({
      repeatMode: 'off',
      repeatCount: 5,
      selectedReciter: 'ar.alafasy',
      autoScroll: true,
    });
  });
});
