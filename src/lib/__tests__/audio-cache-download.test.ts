/**
 * Full-Quran download regression tests.
 *
 * These reproduce the "97/114 forever" bug class without a browser:
 * a fake Cache API (insertion-ordered, like the spec) and a fake bundle
 * endpoint. The old max-entry pruning made 114/114 mathematically
 * unreachable; these tests assert the cache can hold all 6,236 ayahs, that
 * reruns skip cached work, that a single-surah download never evicts another
 * surah, that transient failures are retried, and that quota exhaustion is
 * surfaced instead of silently looping.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { surahs } from '@/data/surahs';
import {
  AudioStorageError,
  downloadFullQuranAudio,
  downloadSurahAudio,
  estimateFullQuranSizeMB,
  estimateSurahSizeMB,
  getAudioCacheSizeMB,
  getCachedAyahCount,
  getCachedSurahs,
  getReciterBitrate,
  type AudioDownloadProgress,
} from '@/lib/audio-cache';

const RECITER = 'ar.alafasy';
const AYAH_BYTES = 32;
const MAGIC = [0x4e, 0x42, 0x52, 0x31]; // NBR1

class FakeCache {
  /** Insertion-ordered, replacing a key appends it again (Cache API spec). */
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

function concat(chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/** Build the NBR1 stream the server would send for one surah. */
function buildBundle(surahNumber: number, only: number[] | null): Uint8Array<ArrayBuffer> {
  const surah = surahs[surahNumber - 1];
  const ayahs = only ?? Array.from({ length: surah.numberOfAyahs }, (_, i) => i + 1);
  const chunks: Uint8Array[] = [new Uint8Array(MAGIC)];

  for (const ayahInSurah of ayahs) {
    const payload = new Uint8Array(AYAH_BYTES).fill(ayahInSurah % 251);
    const header = new Uint8Array(8);
    const view = new DataView(header.buffer);
    view.setUint32(0, ayahInSurah, true);
    view.setUint32(4, payload.byteLength, true);
    chunks.push(header, payload);
  }
  chunks.push(new Uint8Array(8)); // terminator
  return concat(chunks);
}

const fetchMock = vi.fn(async (input: RequestInfo | URL): Promise<Response> => {
  return respond(String(input));
});

/** Default fake server: bundle requests succeed, per-ayah fallback too. */
function respond(url: string): Response {
  const bundle = url.match(/\/api\/quran\/audio\/bundle\/[^/]+\/(\d+)(?:\?only=([\d,]+))?/);
  if (bundle) {
    const surahNumber = Number(bundle[1]);
    const only = bundle[2] ? bundle[2].split(',').map(Number) : null;
    return new Response(buildBundle(surahNumber, only), {
      status: 200,
      headers: { 'Content-Type': 'application/octet-stream' },
    });
  }

  const perAyah = url.match(/\/api\/quran\/audio\/[^/]+\/(\d+)/);
  if (perAyah) {
    return new Response(new Uint8Array(AYAH_BYTES), {
      status: 200,
      headers: { 'Content-Type': 'audio/mpeg' },
    });
  }
  return new Response('not found', { status: 404 });
}

let fakeCache: FakeCache;

beforeEach(() => {
  fakeCache = new FakeCache();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input) => respond(String(input)));

  const fakeCaches = {
    open: async () => fakeCache,
    keys: async () => [`quran-audio-${RECITER}`],
    delete: async () => true,
  };
  vi.stubGlobal('window', { caches: fakeCaches });
  vi.stubGlobal('caches', fakeCaches);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('size estimates', () => {
  it('never produces NaN for the DB array-shaped quality', () => {
    expect(getReciterBitrate({ quality: [64, 128] })).toBe(64);
    expect(getReciterBitrate({ folder: 'Akram_AlAlaqimy_128kbps' })).toBe(128);
    expect(getReciterBitrate({})).toBe(64);
    expect(Number.isFinite(estimateFullQuranSizeMB(NaN))).toBe(true);
    expect(Number.isFinite(estimateSurahSizeMB(1, NaN))).toBe(true);
  });

  it('scales the full-Quran estimate with the bitrate', () => {
    expect(estimateFullQuranSizeMB(64)).toBe(816);
    expect(estimateFullQuranSizeMB(128)).toBe(1632);
  });
});

describe('full Quran audio download', () => {
  it('caches all 6,236 ayahs across 114 surahs and can report completion', async () => {
    await downloadFullQuranAudio(RECITER);

    expect(fakeCache.entries.size).toBe(6236);
    expect(await getCachedAyahCount(RECITER)).toBe(6236);
    expect((await getCachedSurahs(RECITER)).length).toBe(114);

    // Size comes from X-Noor-Bytes metadata, not by re-reading blobs.
    const expectedMB = (6236 * AYAH_BYTES) / (1024 * 1024);
    expect(await getAudioCacheSizeMB(RECITER)).toBeCloseTo(expectedMB, 1);
  });

  it('reports 114 completed surahs and fetches nothing on a rerun', async () => {
    await downloadFullQuranAudio(RECITER);
    fetchMock.mockClear();

    const progress: AudioDownloadProgress[] = [];
    await downloadFullQuranAudio(RECITER, (p) => progress.push(p));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(fakeCache.entries.size).toBe(6236);

    const last = progress[progress.length - 1];
    expect(last.completedSurahs).toBe(114);
    expect(last.completedSurahNumbers).toHaveLength(114);
    expect(last.isDownloading).toBe(false);
  });

  it('does not evict a previously cached surah when another is downloaded', async () => {
    await downloadSurahAudio(114, RECITER);
    await downloadSurahAudio(1, RECITER);

    expect((await getCachedSurahs(RECITER)).sort((a, b) => a - b)).toEqual([1, 114]);
    expect(fakeCache.entries.size).toBe(6 + 7);
  });

  it('retries a surah that failed transiently in the first pass', async () => {
    let surah2BundleAttempts = 0;
    let surah2PoolRequests = 0;

    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const bundle = url.match(/\/api\/quran\/audio\/bundle\/[^/]+\/(\d+)/);
      if (bundle && Number(bundle[1]) === 2) {
        surah2BundleAttempts++;
        if (surah2BundleAttempts === 1) {
          return new Response('upstream down', { status: 502 });
        }
        return respond(url);
      }
      if (bundle) return respond(url);

      // Per-ayah fallback for Al-Baqarah (absolute ayahs 8..293) keeps failing
      // during the first pass; the circuit breaker stops the pool quickly.
      const perAyah = url.match(/\/api\/quran\/audio\/[^/]+\/(\d+)/);
      if (perAyah) {
        const absolute = Number(perAyah[1]);
        if (absolute >= 8 && absolute <= 293) {
          surah2PoolRequests++;
          return new Response('upstream down', { status: 502 });
        }
        return respond(url);
      }
      return new Response('not found', { status: 404 });
    });

    await downloadFullQuranAudio(RECITER);

    expect(surah2BundleAttempts).toBe(2);
    expect(surah2PoolRequests).toBeGreaterThan(0);
    expect(fakeCache.entries.size).toBe(6236);
    expect((await getCachedSurahs(RECITER)).length).toBe(114);
  });

  it('surfaces quota exhaustion as a fatal AudioStorageError', async () => {
    const originalPut = fakeCache.put.bind(fakeCache);
    let puts = 0;
    fakeCache.put = async (key, value) => {
      puts++;
      if (puts > 10) {
        throw new DOMException('Storage quota exceeded', 'QuotaExceededError');
      }
      return originalPut(key, value);
    };

    await expect(downloadFullQuranAudio(RECITER)).rejects.toBeInstanceOf(
      AudioStorageError
    );
  });
});
