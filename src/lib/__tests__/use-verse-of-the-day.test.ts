// @vitest-environment jsdom
/**
 * useVerseOfTheDay — server-selected verse, locale translation and caches.
 *
 * The hook keeps module-level caches, so each test re-imports it after
 * `vi.resetModules()`; the data modules and fetch are mocked.
 */
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

const h = vi.hoisted(() => ({
  getVerseOfTheDay: vi.fn(),
  getAbsoluteAyahNumber: vi.fn(() => 1234),
}));

vi.mock('@/lib/verse-of-the-day', () => ({ getVerseOfTheDay: h.getVerseOfTheDay }));
vi.mock('@/lib/audio-cache', () => ({ getAbsoluteAyahNumber: h.getAbsoluteAyahNumber }));

const STATIC_VERSE = {
  surah: 2,
  ayah: 255,
  text: 'Allah — there is no deity except Him.',
  arabic: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ',
  name: 'Ayat al-Kursi',
  occasion: '',
  occasionEmoji: '',
};

const SERVER_VERSE = {
  surah: 36,
  ayah: 82,
  text: 'When He intends a thing, He says to it, "Be," and it is.',
  arabic: 'إِنَّمَا أَمْرُهُ إِذَا أَرَادَ شَيْئًا أَن يَقُولَ لَهُ كُن فَيَكُونُ',
  name: 'Ya-Sin 82',
  occasion: 'daily',
  occasionEmoji: '🌙',
};

let fetchMock: ReturnType<typeof vi.fn>;

async function load() {
  vi.resetModules();
  return import('@/hooks/use-verse-of-the-day');
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  h.getVerseOfTheDay.mockReset().mockReturnValue(STATIC_VERSE);
  h.getAbsoluteAyahNumber.mockReset().mockReturnValue(1234);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useVerseOfTheDay', () => {
  it('uses the server verse for English without a translation request', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ verse: SERVER_VERSE }));
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('en'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.verse).toEqual(SERVER_VERSE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/verse-of-the-day');
  });

  it('falls back to the static pool when the server request fails', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 503 }));
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('en'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.verse).toEqual(STATIC_VERSE);
  });

  it('falls back when the server payload is malformed', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ verse: { surah: 'x' } }));
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('en'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.verse).toEqual(STATIC_VERSE);
  });

  it('fetches the locale translation for a non-English locale', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/verse-of-the-day') return jsonResponse({ verse: SERVER_VERSE });
      return jsonResponse({ data: { text: 'Azerbaijani translation' } });
    });
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('az'));
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.verse).toEqual({ ...SERVER_VERSE, text: 'Azerbaijani translation' });
    expect(h.getAbsoluteAyahNumber).toHaveBeenCalledWith(36, 82);
    expect(fetchMock.mock.calls[1][0]).toContain('/ayah/1234/az.musayev');
  });

  it('caches translated text per edition, surah and ayah', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/verse-of-the-day') return jsonResponse({ verse: SERVER_VERSE });
      return jsonResponse({ data: { text: 'Azerbaijani translation' } });
    });
    const { useVerseOfTheDay } = await load();

    const first = renderHook(() => useVerseOfTheDay('az'));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => useVerseOfTheDay('az'));
    await waitFor(() => expect(second.result.current.loading).toBe(false));

    // Only the server-verse request remains; the translation came from cache.
    const translationCalls = fetchMock.mock.calls.filter((call) => String(call[0]).includes('/ayah/'));
    expect(translationCalls).toHaveLength(1);
    expect(second.result.current.verse.text).toBe('Azerbaijani translation');
  });

  it('falls back to the English text when the translation request fails', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/verse-of-the-day') return jsonResponse({ verse: SERVER_VERSE });
      return jsonResponse({}, { status: 500 });
    });
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('tr'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.verse).toEqual(SERVER_VERSE);
  });

  it('falls back when the translation payload has no text', async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url === '/api/verse-of-the-day') return jsonResponse({ verse: SERVER_VERSE });
      return jsonResponse({ data: {} });
    });
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('ru'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.verse).toEqual(SERVER_VERSE);
  });

  it('maps Georgian to English and skips the translation request', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ verse: SERVER_VERSE }));
    const { useVerseOfTheDay } = await load();

    const { result } = renderHook(() => useVerseOfTheDay('ka'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.verse).toEqual(SERVER_VERSE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('caches the server verse for the day across hook instances', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ verse: SERVER_VERSE }));
    const { useVerseOfTheDay } = await load();

    const first = renderHook(() => useVerseOfTheDay('en'));
    await waitFor(() => expect(first.result.current.loading).toBe(false));
    first.unmount();

    const second = renderHook(() => useVerseOfTheDay('en'));
    await waitFor(() => expect(second.result.current.loading).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
