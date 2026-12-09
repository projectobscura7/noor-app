/**
 * Full-surah MP3 downloads (reciters whose `surahUrl` streams one file per
 * surah). The response is teed into the Cache API while a second branch is
 * counted for progress; these tests cover success, progress/percent, cache
 * queries, truncation, HTTP failure, cancellation and deletion.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AudioStorageError,
  deleteSurahAudio,
  downloadFullSurahAudio,
  downloadSurahAudio,
  fullSurahAudioUrl,
  getAudioCacheSizeMB,
  getCachedFullSurahBlobUrl,
  getCachedSurahs,
  isSurahCached,
  setReciterCatalog,
  type AudioDownloadProgress,
} from '@/lib/audio-cache';
import { AudioNotDownloadableError, DownloadIncompleteError } from '@/lib/download-errors';

const STREAM = 'stream.test';
const SURAH = 2; // Al-Baqarah
const BODY_SIZE = 1_500_000;

class FakeCache {
  entries = new Map<string, Response>();

  async keys(): Promise<Request[]> {
    return [...this.entries.keys()].map((url) => ({ url } as Request));
  }

  async put(key: string | Request, value: Response): Promise<void> {
    const url = typeof key === 'string' ? key : key.url;
    this.entries.delete(url);
    this.entries.set(url, value);
  }

  async match(key: string | Request): Promise<Response | undefined> {
    const url = typeof key === 'string' ? key : key.url;
    return this.entries.get(url);
  }

  async delete(key: string | Request): Promise<boolean> {
    const url = typeof key === 'string' ? key : key.url;
    return this.entries.delete(url);
  }
}

function audioBody(size = BODY_SIZE): Uint8Array<ArrayBuffer> {
  return new Uint8Array(size).fill(0x49);
}

let fakeCache: FakeCache;
const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
  if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const body = audioBody();
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(body.byteLength),
    },
  });
});

beforeEach(() => {
  fakeCache = new FakeCache();
  setReciterCatalog([
    {
      id: STREAM,
      name: 'Streaming Reciter',
      nameArabic: 'قارئ',
      style: 'Murattal',
      surahUrl: 'https://cdn.islamic.network/quran/audio-surah/128/stream.test/{surah}.mp3',
    },
  ]);
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (_input, init) => {
    if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const body = audioBody();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Content-Length': String(body.byteLength),
      },
    });
  });

  const fakeCaches = {
    open: async () => fakeCache,
    keys: async () => [`quran-audio-${STREAM}`],
    delete: async () => true,
  };
  vi.stubGlobal('window', { caches: fakeCaches });
  vi.stubGlobal('caches', fakeCaches);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('downloadFullSurahAudio', () => {
  it('streams one MP3 into the cache and reports byte progress', async () => {
    const progress: AudioDownloadProgress[] = [];
    await downloadFullSurahAudio(SURAH, STREAM, (p) => progress.push(p));

    expect(fetchMock).toHaveBeenCalledWith(
      fullSurahAudioUrl(STREAM, SURAH),
      expect.objectContaining({ headers: { Accept: 'audio/mpeg' } })
    );

    const final = progress.at(-1)!;
    expect(final).toMatchObject({
      reciterId: STREAM,
      currentSurah: SURAH,
      isDownloading: false,
      completedAyahs: 1,
      completedSurahs: 1,
      percent: 100,
      bytesDownloaded: BODY_SIZE,
    });

    expect(await isSurahCached(STREAM, SURAH)).toBe(true);
    expect(await getCachedSurahs(STREAM)).toEqual([SURAH]);
    // Size comes from the stored response's Content-Length.
    expect(await getAudioCacheSizeMB(STREAM)).toBeCloseTo(1.4, 1);
  });

  it('exposes the cached MP3 as a blob URL for offline playback', async () => {
    await downloadFullSurahAudio(SURAH, STREAM);

    const url = await getCachedFullSurahBlobUrl(STREAM, SURAH);
    expect(url).toMatch(/^blob:/);
    if (url) URL.revokeObjectURL(url);

    // Cache an audio response that is not the download key: no blob URL.
    expect(await getCachedFullSurahBlobUrl(STREAM, 3)).toBeNull();
  });

  it('rejects per-ayah reciters and unknown ids', async () => {
    setReciterCatalog([]);
    await expect(downloadFullSurahAudio(SURAH, 'ar.alafasy')).rejects.toBeInstanceOf(
      AudioNotDownloadableError
    );
    await expect(downloadFullSurahAudio(SURAH, 'ghost.test')).rejects.toBeInstanceOf(
      AudioNotDownloadableError
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps downloadSurahAudio rejecting streaming reciters', async () => {
    await expect(downloadSurahAudio(SURAH, STREAM)).rejects.toBeInstanceOf(
      AudioNotDownloadableError
    );
  });

  it('reports an incomplete download and drops the entry when the body is truncated', async () => {
    fetchMock.mockImplementation(async () => {
      const body = audioBody(1024);
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Content-Length': String(BODY_SIZE), // lies: sends 1 KB
        },
      });
    });

    await expect(downloadFullSurahAudio(SURAH, STREAM)).rejects.toBeInstanceOf(
      DownloadIncompleteError
    );
    expect(await isSurahCached(STREAM, SURAH)).toBe(false);
    expect(fakeCache.entries.size).toBe(0);
  });

  it('fails without caching when the upstream rejects', async () => {
    fetchMock.mockImplementation(async () => new Response('bad gateway', { status: 502 }));

    await expect(downloadFullSurahAudio(SURAH, STREAM)).rejects.toBeInstanceOf(
      DownloadIncompleteError
    );
    expect(fakeCache.entries.size).toBe(0);
  });

  it('throws AbortError when the download is cancelled', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      downloadFullSurahAudio(SURAH, STREAM, undefined, controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(fakeCache.entries.size).toBe(0);
  });

  it('deletes a cached full-surah MP3 per surah', async () => {
    await downloadFullSurahAudio(SURAH, STREAM);
    expect(await isSurahCached(STREAM, SURAH)).toBe(true);

    await deleteSurahAudio(STREAM, SURAH);
    expect(await isSurahCached(STREAM, SURAH)).toBe(false);
  });
});

describe('AudioStorageError', () => {
  it('maps a quota failure from cache.put to AudioStorageError', async () => {
    fakeCache.put = vi.fn(async () => {
      const error = new Error('quota exceeded');
      error.name = 'QuotaExceededError';
      throw error;
    });

    await expect(downloadFullSurahAudio(SURAH, STREAM)).rejects.toBeInstanceOf(
      AudioStorageError
    );
  });
});
