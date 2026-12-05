// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  downloadDhikrMedia,
  isDhikrMediaDownloaded,
  isDownloadableDhikrMedia,
  removeDhikrMediaDownload,
} from '@/lib/dhikr-offline';

const MEDIA_URL = '/api/dhikr/media/content-1';

describe('Dhikr offline media', () => {
  const store = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (url: string) => store.get(String(url))),
    put: vi.fn(async (url: string, response: Response) => {
      store.set(String(url), response);
    }),
    delete: vi.fn(async (url: string) => {
      store.delete(String(url));
      return true;
    }),
    keys: vi.fn(async () => [...store.keys()].map((key) => new Request(key))),
  };

  beforeEach(() => {
    store.clear();
    vi.clearAllMocks();
    vi.stubGlobal('caches', { open: vi.fn(async () => cache) });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('only treats managed media URLs as downloadable', () => {
    expect(isDownloadableDhikrMedia(MEDIA_URL)).toBe(true);
    expect(isDownloadableDhikrMedia('/audio/dhikr/subhanallah.mp3')).toBe(false);
    expect(isDownloadableDhikrMedia(null)).toBe(false);
  });

  it('downloads, detects and removes cached media', async () => {
    const body = new Uint8Array([1, 2, 3, 4]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body, { status: 200, headers: { 'content-type': 'audio/mpeg' } }))
    );

    expect(await isDhikrMediaDownloaded(MEDIA_URL)).toBe(false);
    const size = await downloadDhikrMedia(MEDIA_URL);
    expect(size).toBe(body.length);
    expect(cache.put).toHaveBeenCalledTimes(1);
    expect(await isDhikrMediaDownloaded(MEDIA_URL)).toBe(true);

    await removeDhikrMediaDownload(MEDIA_URL);
    expect(cache.delete).toHaveBeenCalledTimes(1);
    expect(await isDhikrMediaDownloaded(MEDIA_URL)).toBe(false);
  });

  it('throws when the download response is not ok', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })));
    await expect(downloadDhikrMedia(MEDIA_URL)).rejects.toThrow('Download failed');
    expect(cache.put).not.toHaveBeenCalled();
  });
});
