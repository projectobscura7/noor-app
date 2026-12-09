/**
 * IndexedDB translation-cache tests.
 *
 * `fake-indexeddb/auto` provides a real in-memory IndexedDB implementation and
 * a localStorage stub tracks the "fully downloaded" marker. The module keeps a
 * module-level DB handle, so the suite uses one instance and clears state
 * between tests instead of re-importing.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';
import {
  cacheSurah,
  clearCache,
  deleteTranslation,
  downloadTranslation,
  evictTranslations,
  getCacheSize,
  getCachedSurah,
  getCachedTranslations,
  isTranslationFullyCached,
  type CachedSurah,
} from '@/lib/translation-cache';
import { DownloadIncompleteError } from '@/lib/download-errors';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string): string | null {
    return this.values.has(key) ? this.values.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }
  removeItem(key: string): void {
    this.values.delete(key);
  }
  clear(): void {
    this.values.clear();
  }
}

function surahData(number: number, edition = 'en.sahih'): CachedSurah {
  return { surahNumber: number, edition, ayahs: [] };
}

/** A record with a known payload size so byte-budget tests are deterministic. */
function sizedSurahData(number: number, edition: string, textLength: number): CachedSurah {
  return {
    surahNumber: number,
    edition,
    ayahs: [
      {
        number: 1,
        text: 'x'.repeat(textLength),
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

function payloadBytes(data: CachedSurah): number {
  return new Blob([JSON.stringify(data)]).size;
}

beforeEach(async () => {
  vi.stubGlobal('localStorage', new MemoryStorage());
  await clearCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getCachedSurah / cacheSurah', () => {
  it('returns null for an uncached surah and the stored value afterwards', async () => {
    expect(await getCachedSurah(1, 'en.sahih')).toBeNull();

    await cacheSurah(1, 'en.sahih', surahData(1));
    expect(await getCachedSurah(1, 'en.sahih')).toEqual(surahData(1));

    // Keyed per edition.
    expect(await getCachedSurah(1, 'tr.diyanet')).toBeNull();
  });

  it('returns all cached editions for a surah and skips missing ones', async () => {
    await cacheSurah(2, 'en.sahih', surahData(2, 'en.sahih'));
    await cacheSurah(2, 'tr.diyanet', surahData(2, 'tr.diyanet'));

    const cached = await getCachedTranslations(2, ['en.sahih', 'tr.diyanet', 'missing']);
    expect(cached.map((entry) => entry.id)).toEqual(['en.sahih', 'tr.diyanet']);
    expect(cached[0].data).toEqual(surahData(2, 'en.sahih'));
  });
});

describe('getCacheSize', () => {
  it('counts the stored records and reports a size string', async () => {
    expect(await getCacheSize()).toEqual({ entries: 0, sizeMB: '0.0' });

    await cacheSurah(1, 'en.sahih', surahData(1));
    await cacheSurah(2, 'en.sahih', surahData(2));

    const size = await getCacheSize();
    expect(size.entries).toBe(2);
    expect(size.sizeMB).toMatch(/^\d+\.\d$/);
  });
});

describe('deleteTranslation / clearCache', () => {
  it('removes one edition, including the historic Arabic alias', async () => {
    await cacheSurah(1, 'quran-uthmani', surahData(1, 'quran-uthmani'));
    await cacheSurah(1, 'quran-uthmani-cache', surahData(1, 'quran-uthmani-cache'));
    await cacheSurah(1, 'en.sahih', surahData(1));

    await deleteTranslation('quran-uthmani');

    expect(await getCachedSurah(1, 'quran-uthmani')).toBeNull();
    expect(await getCachedSurah(1, 'quran-uthmani-cache')).toBeNull();
    expect(await getCachedSurah(1, 'en.sahih')).toEqual(surahData(1));
  });

  it('clears every record and the fully-downloaded tracker', async () => {
    await cacheSurah(1, 'en.sahih', surahData(1));
    await cacheSurah(2, 'en.sahih', surahData(2));

    await clearCache();

    expect((await getCacheSize()).entries).toBe(0);
    expect(await getCachedSurah(1, 'en.sahih')).toBeNull();
    expect(localStorage.getItem('quran-fully-downloaded')).toBeNull();
  });
});

describe('downloadTranslation', () => {
  it('marks an already-complete edition as downloaded without fetching', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (let surah = 1; surah <= 114; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }

    const progress: Array<{ completed: number; failed: number; isDownloading: boolean }> = [];
    await downloadTranslation('en.sahih', (p) => progress.push(p));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(isTranslationFullyCached('en.sahih')).toBe(true);
    expect(progress.at(-1)).toEqual({
      translationId: 'en.sahih',
      total: 114,
      completed: 114,
      failed: 0,
      isDownloading: false,
    });
  });

  it('downloads only the missing surahs through the server proxy', async () => {
    for (let surah = 1; surah <= 111; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    const fetchMock = vi.fn(async (url: string) => {
      const match = url.match(/surah%2F(\d+)%2F/);
      return jsonResponse({ code: 200, data: surahData(Number(match![1])) });
    });
    vi.stubGlobal('fetch', fetchMock);

    const progress: Array<{ completed: number; failed: number; isDownloading: boolean }> = [];
    await downloadTranslation('en.sahih', (p) =>
      progress.push({ completed: p.completed, failed: p.failed, isDownloading: p.isDownloading })
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls.map((call) => call[0])).toEqual(
      expect.arrayContaining([
        expect.stringContaining('/api/quran/surah?path=surah%2F112%2Fen.sahih'),
        expect.stringContaining('/api/quran/surah?path=surah%2F113%2Fen.sahih'),
        expect.stringContaining('/api/quran/surah?path=surah%2F114%2Fen.sahih'),
      ])
    );
    expect(await getCachedSurah(112, 'en.sahih')).toEqual(surahData(112));
    expect(progress[0]).toEqual({ completed: 111, failed: 0, isDownloading: true });
    expect(progress.at(-1)).toEqual({ completed: 114, failed: 0, isDownloading: false });
    expect(isTranslationFullyCached('en.sahih')).toBe(true);
  });

  it('throws DownloadIncompleteError when retries are exhausted', async () => {
    for (let surah = 1; surah <= 112; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    const fetchMock = vi.fn(async () => jsonResponse({}, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    const progress: Array<{ failed: number; isDownloading: boolean }> = [];
    await expect(
      downloadTranslation('en.sahih', (p) =>
        progress.push({ failed: p.failed, isDownloading: p.isDownloading })
      )
    ).rejects.toBeInstanceOf(DownloadIncompleteError);

    // Two missing surahs, three attempts each (initial + two retries).
    expect(fetchMock).toHaveBeenCalledTimes(6);
    expect(progress.at(-1)).toEqual({ failed: 2, isDownloading: false });
    expect(isTranslationFullyCached('en.sahih')).toBe(false);
  }, 15_000);

  it('throws DownloadIncompleteError on an upstream body error', async () => {
    for (let surah = 1; surah <= 113; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ code: 500, data: null })));

    const progress: Array<{ failed: number }> = [];
    await expect(
      downloadTranslation('en.sahih', (p) => progress.push({ failed: p.failed }))
    ).rejects.toBeInstanceOf(DownloadIncompleteError);

    expect(progress.at(-1)?.failed).toBe(1);
  });

  it('throws AbortError and reports a final non-downloading state when aborted before start', async () => {
    for (let surah = 1; surah <= 111; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    controller.abort();

    const progress: Array<{ isDownloading: boolean }> = [];
    await expect(
      downloadTranslation('en.sahih', (p) => progress.push({ isDownloading: p.isDownloading }), controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(fetchMock).not.toHaveBeenCalled();
    expect(progress.at(-1)?.isDownloading).toBe(false);
    expect(isTranslationFullyCached('en.sahih')).toBe(false);
  });

  it('passes the signal to fetch and aborts mid-flight', async () => {
    for (let surah = 1; surah <= 113; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    const controller = new AbortController();
    const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
      expect(init?.signal).toBeDefined();
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
        setTimeout(() => controller.abort(), 0);
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const progress: Array<{ isDownloading: boolean }> = [];
    await expect(
      downloadTranslation('en.sahih', (p) => progress.push({ isDownloading: p.isDownloading }), controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(progress.at(-1)?.isDownloading).toBe(false);
    expect(isTranslationFullyCached('en.sahih')).toBe(false);
  });
});

describe('evictTranslations', () => {
  it('evicts whole editions instead of leaving one half-cached', async () => {
    for (let surah = 1; surah <= 3; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }
    await new Promise((resolve) => setTimeout(resolve, 2));
    for (let surah = 1; surah <= 3; surah++) {
      await cacheSurah(surah, 'tr.diyanet', surahData(surah, 'tr.diyanet'));
    }

    await evictTranslations({ maxEntries: 3 });

    const english = await getCachedTranslations(1, ['en.sahih']);
    const turkish = await getCachedTranslations(1, ['tr.diyanet']);
    // Exactly one edition survives, with all its records.
    expect(english.length + turkish.length).toBe(1);
    expect((await getCacheSize()).entries).toBe(3);

    const survivor = english.length === 1 ? 'en.sahih' : 'tr.diyanet';
    for (let surah = 1; surah <= 3; surah++) {
      expect(await getCachedSurah(surah, survivor)).not.toBeNull();
    }
  });

  it('clears the fully-downloaded flag for an evicted edition', async () => {
    localStorage.setItem('quran-fully-downloaded', JSON.stringify(['en.sahih']));
    expect(isTranslationFullyCached('en.sahih')).toBe(true);

    for (let surah = 1; surah <= 3; surah++) {
      await cacheSurah(surah, 'en.sahih', surahData(surah));
    }

    await evictTranslations({ maxEntries: 1 });

    expect(isTranslationFullyCached('en.sahih')).toBe(false);
    expect((await getCacheSize()).entries).toBe(0);
  });

  it('drops TTL-expired editions and their flags without touching fresh ones', async () => {
    localStorage.setItem('quran-fully-downloaded', JSON.stringify(['en.sahih', 'tr.diyanet']));
    await cacheSurah(1, 'en.sahih', surahData(1));
    await cacheSurah(2, 'en.sahih', surahData(2));
    await cacheSurah(1, 'tr.diyanet', surahData(1, 'tr.diyanet'));

    await evictTranslations({ now: Date.now() + 91 * 24 * 60 * 60 * 1000 });

    expect((await getCacheSize()).entries).toBe(0);
    expect(isTranslationFullyCached('en.sahih')).toBe(false);
    expect(isTranslationFullyCached('tr.diyanet')).toBe(false);
  });
});

describe('evictTranslations — byte budget', () => {
  const en = sizedSurahData(1, 'en.sahih', 4000);
  const tr = sizedSurahData(1, 'tr.diyanet', 4000);
  const editionBytes = payloadBytes(en) * 3; // three records per edition

  async function seedEdition(edition: string, data: CachedSurah): Promise<void> {
    for (let surah = 1; surah <= 3; surah++) {
      await cacheSurah(surah, edition, { ...data, surahNumber: surah });
    }
  }

  it('evicts a whole edition when the byte budget is exceeded under the entry cap', async () => {
    await seedEdition('en.sahih', en);
    await new Promise((resolve) => setTimeout(resolve, 2));
    await seedEdition('tr.diyanet', tr);

    // Two editions (~6 records) exceed 4.5 records' worth of bytes; one
    // edition (~3 records) fits. Entries stay below maxEntries throughout.
    await evictTranslations({ maxEntries: 100, maxBytes: editionBytes * 1.5 });

    expect((await getCacheSize()).entries).toBe(3);
    // The older (partial) edition went first; the survivor keeps all records.
    expect(await getCachedSurah(1, 'en.sahih')).toBeNull();
    for (let surah = 1; surah <= 3; surah++) {
      expect(await getCachedSurah(surah, 'tr.diyanet')).not.toBeNull();
    }
  });

  it('evicts a partial edition before a complete one when bytes force the choice', async () => {
    localStorage.setItem('quran-fully-downloaded', JSON.stringify(['en.sahih']));
    const small = sizedSurahData(1, 'en.sahih', 2000);
    const large = sizedSurahData(1, 'tr.diyanet', 4000);

    await seedEdition('en.sahih', small);
    await seedEdition('tr.diyanet', large);

    // total = 3 small (~half of 3 large) + 3 large; budget leaves room for
    // the small complete edition but not both.
    await evictTranslations({ maxEntries: 100, maxBytes: payloadBytes(large) * 4 });

    expect((await getCacheSize()).entries).toBe(3);
    for (let surah = 1; surah <= 3; surah++) {
      expect(await getCachedSurah(surah, 'en.sahih')).not.toBeNull();
      expect(await getCachedSurah(surah, 'tr.diyanet')).toBeNull();
    }
    expect(isTranslationFullyCached('en.sahih')).toBe(true);
  });

  it('never evicts the protected edition, even over budget', async () => {
    await seedEdition('en.sahih', en);
    await seedEdition('tr.diyanet', tr);

    await evictTranslations({
      maxEntries: 100,
      maxBytes: editionBytes * 1.5,
      protectedEdition: 'tr.diyanet',
    });

    for (let surah = 1; surah <= 3; surah++) {
      expect(await getCachedSurah(surah, 'en.sahih')).toBeNull();
      expect(await getCachedSurah(surah, 'tr.diyanet')).not.toBeNull();
    }
  });
});
