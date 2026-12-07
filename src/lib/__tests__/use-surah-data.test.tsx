// @vitest-environment jsdom
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';

const cacheMocks = vi.hoisted(() => ({
  getCachedSurah: vi.fn(async (..._args: unknown[]) => null as unknown),
  getCachedTranslations: vi.fn(async (..._args: unknown[]) => [] as unknown),
  cacheSurah: vi.fn(async (..._args: unknown[]) => undefined),
}));

vi.mock('@/lib/translation-cache', () => ({
  getCachedSurah: cacheMocks.getCachedSurah,
  getCachedTranslations: cacheMocks.getCachedTranslations,
  cacheSurah: cacheMocks.cacheSurah,
}));

import {
  fetchSurahData,
  isUsableSurah,
  resolveTranslationIds,
  SurahFetchError,
  useSurahData,
} from '@/hooks/use-surah-data';

function surahData(surahNumber = 1) {
  return {
    number: surahNumber,
    name: 'Al-Fatihah',
    englishName: 'Al-Fatihah',
    englishNameTranslation: 'The Opening',
    numberOfAyahs: 1,
    revelationType: 'Meccan' as const,
    ayahs: [
      {
        number: 1,
        text: 'بِسْمِ اللَّهِ',
        numberInSurah: 1,
        juz: 1,
        manzil: 1,
        page: 1,
        ruku: 1,
        hizbQuarter: 1,
        sajda: false,
      },
    ],
  };
}

function cachedData(surahNumber = 1) {
  return {
    surahNumber,
    edition: 'quran-uthmani',
    ayahs: surahData(surahNumber).ayahs,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function pendingFetch(_url: RequestInfo | URL, init?: RequestInit) {
  return new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () =>
      reject(new DOMException('Aborted', 'AbortError'))
    );
  });
}

function hookWrapper(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  cacheMocks.getCachedSurah.mockResolvedValue(null);
  cacheMocks.getCachedTranslations.mockResolvedValue([]);
  cacheMocks.cacheSurah.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', vi.fn(pendingFetch));
});

afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

describe('use-surah-data helpers', () => {
  it('normalizes legacy translation settings and validates surah shapes', () => {
    expect(resolveTranslationIds(['en.sahih', 'en.yusufali'])).toEqual([
      'en.sahih',
      'en.yusufali',
    ]);
    expect(resolveTranslationIds('en.sahih')).toEqual(['en.sahih']);
    expect(resolveTranslationIds(undefined)).toEqual(['en.sahih']);

    expect(isUsableSurah(surahData(1), 1)).toBe(true);
    expect(isUsableSurah(cachedData(1), 1)).toBe(true);
    expect(isUsableSurah(surahData(2), 1)).toBe(false);
    expect(isUsableSurah({ number: 1, ayahs: [] }, 1)).toBe(false);
    expect(isUsableSurah(null, 1)).toBe(false);
  });

  it('returns a fully cached bundle without touching the network', async () => {
    cacheMocks.getCachedTranslations.mockResolvedValue([
      { id: 'en.sahih', data: cachedData() },
    ]);
    cacheMocks.getCachedSurah.mockResolvedValue(cachedData());

    const bundle = await fetchSurahData(1, ['en.sahih']);

    expect(fetch).not.toHaveBeenCalled();
    expect(bundle.data.ayahs).toHaveLength(1);
    expect(bundle.translations.map((translation) => translation.id)).toEqual(['en.sahih']);
    expect(cacheMocks.cacheSurah).not.toHaveBeenCalled();
  });

  it('ignores an empty cached Arabic record and refetches it', async () => {
    cacheMocks.getCachedSurah.mockResolvedValue({
      surahNumber: 1,
      edition: 'quran-uthmani',
      ayahs: [],
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          code: 200,
          data: surahData(),
          translations: [{ id: 'en.sahih', data: surahData() }],
          translation: surahData(),
        })
      )
    );

    const bundle = await fetchSurahData(1, ['en.sahih']);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(bundle.data.ayahs).toHaveLength(1);
    expect(cacheMocks.cacheSurah).toHaveBeenCalledWith(
      1,
      'quran-uthmani',
      expect.anything()
    );
  });

  it('throws a status-bearing error on non-ok responses and caches nothing', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => jsonResponse({ code: 502, data: null }, 503))
    );

    await expect(fetchSurahData(1, ['en.sahih'])).rejects.toMatchObject({
      name: 'SurahFetchError',
      status: 503,
    });
    expect(cacheMocks.cacheSurah).not.toHaveBeenCalled();
  });

  it('rejects malformed 200 payloads instead of caching an empty surah', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          code: 200,
          data: { number: 1, ayahs: [] },
          translations: [],
        })
      )
    );

    await expect(fetchSurahData(1, ['en.sahih'])).rejects.toBeInstanceOf(SurahFetchError);
    expect(cacheMocks.cacheSurah).not.toHaveBeenCalled();
  });

  it('falls back to valid cached Arabic when the network fails', async () => {
    cacheMocks.getCachedSurah.mockResolvedValue(cachedData());
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));

    const bundle = await fetchSurahData(1, ['en.sahih']);
    expect(bundle.data.ayahs).toHaveLength(1);
    expect(bundle.translations).toEqual([]);
  });

  it('aborts the upstream request when the caller signal aborts', async () => {
    let started: (() => void) | undefined;
    const startedPromise = new Promise<void>((resolve) => {
      started = resolve;
    });
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: RequestInfo | URL, init?: RequestInit) => {
        started?.();
        return pendingFetch(_url, init);
      })
    );

    const controller = new AbortController();
    const promise = fetchSurahData(1, ['en.sahih'], controller.signal);
    await startedPromise;
    controller.abort();

    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('useSurahData query', () => {
  it('keeps the previous data for a translation change but not for a surah change', async () => {
    cacheMocks.getCachedTranslations.mockResolvedValue([
      { id: 'en.sahih', data: cachedData() },
    ]);
    cacheMocks.getCachedSurah.mockResolvedValue(cachedData());

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result, rerender, unmount } = renderHook(
      ({ surahNumber, ids }) => useSurahData(surahNumber, ids),
      {
        wrapper: hookWrapper(client),
        initialProps: { surahNumber: 1, ids: ['en.sahih'] },
      }
    );

    await waitFor(() => expect(result.current.data).toBeTruthy());

    // A missing translation leaves the query pending; the same surah keeps
    // its previous ayahs as placeholder data.
    rerender({ surahNumber: 1, ids: ['en.sahih', 'en.yusufali'] });
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(true));
    expect(result.current.isPending).toBe(false);
    expect(result.current.data?.translations).toHaveLength(1);

    // A new surah must never show the old surah's ayahs.
    rerender({ surahNumber: 2, ids: ['en.sahih', 'en.yusufali'] });
    await waitFor(() => expect(result.current.isPending).toBe(true));
    expect(result.current.data).toBeUndefined();

    unmount();
  });

  it('resolves from IndexedDB while the browser reports offline', async () => {
    cacheMocks.getCachedTranslations.mockResolvedValue([
      { id: 'en.sahih', data: cachedData() },
    ]);
    cacheMocks.getCachedSurah.mockResolvedValue(cachedData());
    onlineManager.setOnline(false);

    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { result } = renderHook(() => useSurahData(1, ['en.sahih']), {
      wrapper: hookWrapper(client),
    });

    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(fetch).not.toHaveBeenCalled();
  });
});
