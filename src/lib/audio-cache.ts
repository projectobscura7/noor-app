/**
 * Audio download & cache service using the Cache API.
 * Stores per-ayah MP3 files so they can be played offline.
 *
 * Cache name per reciter:  quran-audio-{reciterId}
 * Each entry is cached under its CDN URL as key.
 */

import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';
import { AudioNotDownloadableError, DownloadIncompleteError } from '@/lib/download-errors';
import { surahs, reciters } from '@/data/surahs';
import type { Reciter } from '@/lib/quran-types';

// ─── Absolute ayah number (global across entire Quran) ───
const CUMULATIVE_AYAHS: number[] = [];
(function buildCumulative() {
  let sum = 0;
  for (const s of surahs) {
    CUMULATIVE_AYAHS.push(sum);
    sum += s.numberOfAyahs;
  }
})();

/** Get the absolute (global) ayah number for a given surah + ayah-in-surah. */
export function getAbsoluteAyahNumber(surahNumber: number, ayahInSurah: number): number {
  return CUMULATIVE_AYAHS[surahNumber - 1] + ayahInSurah;
}

/** Convert absolute ayah number back to surah + ayah-in-surah. */
export function getSurahAndAyah(absoluteAyah: number): { surah: number; ayah: number } {
  for (let i = CUMULATIVE_AYAHS.length - 1; i >= 0; i--) {
    if (absoluteAyah > CUMULATIVE_AYAHS[i]) {
      return { surah: i + 1, ayah: absoluteAyah - CUMULATIVE_AYAHS[i] };
    }
  }
  return { surah: 1, ayah: absoluteAyah };
}

/** Get all absolute ayah numbers for a surah (1-indexed array). */
export function getSurahAyahNumbers(surahNumber: number): number[] {
  const start = CUMULATIVE_AYAHS[surahNumber - 1];
  const count = surahs[surahNumber - 1].numberOfAyahs;
  return Array.from({ length: count }, (_, i) => start + i + 1);
}

/**
 * Average ayah MP3 size, measured from complete full-Quran downloads:
 * 6,236 ayahs produced ~820 MB on the default CDN quality (~134 KB/ayah).
 * The old 50 KB figure understated the download by ~2.7×.
 */
const AVG_AYAH_KB_AT_64KBPS = 134;

/**
 * Nominal bitrate for size estimates. Accepts unknown runtime shapes because
 * the DB-backed reciter API historically returned `quality` as an array
 * (`[64, 128]`); a raw array used to turn every size label into "NaN MB".
 */
export function getReciterBitrate(reciter: { quality?: unknown; folder?: unknown }): number {
  const quality = reciter.quality;
  if (typeof quality === 'number' && Number.isFinite(quality) && quality > 0) {
    return quality;
  }
  if (Array.isArray(quality)) {
    const first = quality.find(
      (q) => typeof q === 'number' && Number.isFinite(q) && q > 0
    );
    if (typeof first === 'number') return first;
  }
  if (typeof reciter.folder === 'string') {
    const match = reciter.folder.match(/(\d+)kbps/i);
    if (match) return Number(match[1]);
  }
  return 64;
}

function safeBitrate(bitrateKbps: number): number {
  return Number.isFinite(bitrateKbps) && bitrateKbps > 0 ? bitrateKbps : 64;
}

/** Estimate size in MB for a surah's audio (defaults to 64 kbps). */
export function estimateSurahSizeMB(surahNumber: number, bitrateKbps = 64): number {
  const count = surahs[surahNumber - 1].numberOfAyahs;
  const bytes = count * AVG_AYAH_KB_AT_64KBPS * 1024 * (safeBitrate(bitrateKbps) / 64);
  return Number((bytes / (1024 * 1024)).toFixed(1));
}

/** Estimate total Quran size in MB (defaults to 64 kbps). */
export function estimateFullQuranSizeMB(bitrateKbps = 64): number {
  const bytes = 6236 * AVG_AYAH_KB_AT_64KBPS * 1024 * (safeBitrate(bitrateKbps) / 64);
  return Number((bytes / (1024 * 1024)).toFixed(0));
}

// ─── Cache API helpers ───
function cacheName(reciterId: string) {
  return `quran-audio-${reciterId}`;
}

/**
 * One Cache API entry per ayah is the natural maximum: 6236. Do NOT evict by
 * entry count — a full-Quran download must be able to keep all 6236 ayahs.
 * The old 5000-entry cap deleted the oldest ~1200 ayahs after every run, so
 * "Download Remaining" re-downloaded one window while evicting another and
 * 114/114 was mathematically unreachable (retries cycled 105 → 102 → 97…).
 * Storage pressure is handled by the browser quota, surfaced as
 * AudioStorageError below.
 */

/**
 * Raised when the browser refuses to store more audio (quota exhausted).
 * Callers must surface this to the user instead of retrying forever.
 */
export class AudioStorageError extends Error {
  constructor(message = 'Audio storage is full') {
    super(message);
    this.name = 'AudioStorageError';
  }
}

function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { name?: string; code?: number; message?: string };
  return (
    candidate.name === 'QuotaExceededError' ||
    candidate.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    candidate.code === 22 ||
    candidate.code === 1014 ||
    (typeof candidate.message === 'string' && /quota|storage is full/i.test(candidate.message))
  );
}

/**
 * Store one ayah, normalizing failures: quota exhaustion becomes a fatal
 * AudioStorageError (the UI explains it), anything else stays a normal
 * per-ayah failure that the caller may retry.
 *
 * X-Noor-Bytes lets the Download Center show cache size from response
 * metadata instead of reading hundreds of MB of blobs back out of the cache.
 */
async function putAudioBytes(
  cache: Cache,
  cacheKey: string,
  body: Blob | ArrayBuffer,
  byteLength: number
): Promise<void> {
  try {
    await cache.put(
      cacheKey,
      new Response(body, {
        headers: {
          'Content-Type': 'audio/mpeg',
          'X-Noor-Bytes': String(byteLength),
        },
      })
    );
  } catch (error) {
    if (isQuotaError(error)) throw new AudioStorageError();
    throw error;
  }
}

function getReciterQuality(reciterId: string): number {
  return findCatalogReciter(reciterId)?.quality || 128;
}

function getReciterFolder(reciterId: string): string | undefined {
  return findCatalogReciter(reciterId)?.folder;
}

/**
 * The active reciter catalog from `/api/reciters` (which may include
 * admin-added streaming reciters). Hydrated by `useReciters`; static fallback.
 */
let reciterCatalog: Reciter[] = reciters;

export function setReciterCatalog(list: Reciter[]): void {
  reciterCatalog = list.length > 0 ? list : reciters;
}

function findCatalogReciter(reciterId: string): Reciter | undefined {
  return (
    reciterCatalog.find((r) => r.id === reciterId) ??
    reciters.find((r) => r.id === reciterId)
  );
}

/**
 * Full-surah reciters stream one MP3 and have no per-ayah files; an id that is
 * in neither the active nor the static catalog has no working upstream either.
 * Both cases must surface to the UI instead of downloading nothing.
 */
function assertReciterDownloadable(reciterId: string): void {
  const reciter = findCatalogReciter(reciterId);
  if (!reciter || reciter.surahUrl) {
    throw new AudioNotDownloadableError();
  }
}

function audioUrl(reciterId: string, absoluteAyah: number): string {
  const folder = getReciterFolder(reciterId);
  if (folder) {
    const { surah, ayah } = getSurahAndAyah(absoluteAyah);
    return `${EVERYAYAH_BASE}/${folder}/${String(surah).padStart(3, '0')}${String(ayah).padStart(3, '0')}.mp3`;
  }
  const quality = getReciterQuality(reciterId);
  return `${AUDIO_CDN_BASE}/${quality}/${reciterId}/${absoluteAyah}.mp3`;
}

/** Proxy URL for fetching — avoids CORS/CSP issues in sandboxed environments */
function fetchUrl(reciterId: string, absoluteAyah: number): string {
  const folder = getReciterFolder(reciterId);
  if (folder) {
    const { surah, ayah } = getSurahAndAyah(absoluteAyah);
    return `/api/quran/audio/everyayah/${folder}/${String(surah).padStart(3, '0')}${String(ayah).padStart(3, '0')}`;
  }
  const quality = getReciterQuality(reciterId);
  return `/api/quran/audio/${reciterId}/${absoluteAyah}?quality=${quality}`;
}

/**
 * Cache key for a full-surah reciter's single MP3: the same-origin streaming
 * proxy URL. Downloading caches this URL's response; playback reads it back as
 * a blob URL, so the same key serves both.
 */
export function fullSurahAudioUrl(reciterId: string, surahNumber: number): string {
  return `/api/quran/audio/surah/${encodeURIComponent(reciterId)}/${surahNumber}`;
}

/**
 * Same-origin per-ayah playback URL for a given reciter. Reciters that stream
 * one MP3 per surah cannot start at an arbitrary ayah, so callers that need a
 * single ayah (memorization practice) fall back to the default per-ayah
 * reciter.
 */
export function ayahAudioUrl(reciterId: string, absoluteAyah: number): string {
  const reciter = findCatalogReciter(reciterId);
  if (!reciter || reciter.surahUrl) return `/api/quran/audio/ar.alafasy/${absoluteAyah}`;
  return fetchUrl(reciterId, absoluteAyah);
}

/** A reciter that streams one MP3 per surah instead of per-ayah files. */
function fullSurahReciter(reciterId: string): Reciter | undefined {
  const reciter = findCatalogReciter(reciterId);
  return reciter?.surahUrl ? reciter : undefined;
}

/**
 * Parallel download workers (fallback path).
 *
 * Used when the surah bundle endpoint is unavailable, or for the ayahs a
 * bundle skipped. A pool keeps this many requests in flight continuously;
 * note browsers cap HTTP/1.1 at ~6 connections per origin, so the bundle
 * endpoint is the primary path — it turns a whole surah into ONE request.
 */
const DOWNLOAD_CONCURRENCY = 24;

/** Abort a download when the upstream is clearly dead (all failures, no wins). */
const FAILURE_CIRCUIT_THRESHOLD = 20;

interface PoolCounters {
  completed: number;
  failed: number;
  bytes: number;
}

async function downloadAyahsPool(
  ayahNumbers: number[],
  reciterId: string,
  cache: Cache,
  counters: PoolCounters,
  onProgress: () => void,
  signal?: AbortSignal,
  knownKeys?: Set<string>
): Promise<void> {
  if (ayahNumbers.length === 0) return;
  let next = 0;
  let circuitOpen = false;

  const worker = async () => {
    while (true) {
      if (circuitOpen || signal?.aborted) return;
      const index = next++;
      if (index >= ayahNumbers.length) return;
      const ayahNum = ayahNumbers[index];
      const cacheKey = audioUrl(reciterId, ayahNum);
      try {
        const resp = await fetch(fetchUrl(reciterId, ayahNum), { signal });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const blob = await resp.blob();
        if (blob.size === 0) throw new Error('Empty audio response');
        await putAudioBytes(cache, cacheKey, blob, blob.size);
        knownKeys?.add(cacheKey);
        counters.completed++;
        counters.bytes += blob.size;
      } catch (error) {
        // Storage exhaustion is fatal for the whole download — retrying
        // individual ayahs cannot succeed.
        if (error instanceof AudioStorageError) {
          circuitOpen = true;
          throw error;
        }
        counters.failed++;
        if (counters.completed === 0 && counters.failed >= FAILURE_CIRCUIT_THRESHOLD) {
          circuitOpen = true;
        }
      }
      onProgress();
    }
  };

  const workers = Math.min(DOWNLOAD_CONCURRENCY, ayahNumbers.length);
  await Promise.all(Array.from({ length: workers }, worker));
}

/** Magic bytes of the surah bundle stream ("NBR1"). */
const BUNDLE_MAGIC = 'NBR1';

/**
 * Download a surah through the single-request bundle endpoint.
 *
 * The server fetches all requested ayahs in parallel and streams them as
 * `uint32 ayah | uint32 length | mp3 bytes` records, terminated by `0 | 0`.
 * This sidesteps the browser's per-origin connection cap (the previous
 * bottleneck: ~15 ayahs/s despite the server sustaining ~90/s).
 *
 * Returns the absolute ayah numbers that were cached, or null when the bundle
 * itself is unusable (caller falls back to per-ayah downloads). A stream that
 * dies midway keeps everything cached so far; the caller fetches the rest.
 */
async function downloadSurahBundle(
  surahNumber: number,
  reciterId: string,
  cache: Cache,
  counters: PoolCounters,
  onProgress: () => void,
  signal?: AbortSignal,
  knownKeys?: Set<string>,
  onlyAbsolute?: number[]
): Promise<Set<number> | null> {
  const surahStart = getAbsoluteAyahNumber(surahNumber, 1) - 1;
  let url = `/api/quran/audio/bundle/${encodeURIComponent(reciterId)}/${surahNumber}`;
  if (onlyAbsolute && onlyAbsolute.length > 0) {
    const relative = onlyAbsolute.map((n) => n - surahStart).sort((a, b) => a - b);
    url += `?only=${relative.join(',')}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      signal,
      headers: { Accept: 'application/octet-stream' },
    });
  } catch {
    return null;
  }
  if (!response.ok || !response.body) return null;

  const reader = response.body.getReader();
  let buffer = new Uint8Array(0);
  let magicSeen = false;
  const cachedAyahs = new Set<number>();

  const append = (chunk: Uint8Array) => {
    const merged = new Uint8Array(buffer.length + chunk.length);
    merged.set(buffer, 0);
    merged.set(chunk, buffer.length);
    buffer = merged;
  };

  try {
    while (true) {
      if (signal?.aborted) return cachedAyahs;
      const { done, value } = await reader.read();
      if (done) break;
      append(value);

      if (!magicSeen) {
        if (buffer.length < 4) continue;
        const magic = String.fromCharCode(buffer[0], buffer[1], buffer[2], buffer[3]);
        if (magic !== BUNDLE_MAGIC) {
          void reader.cancel().catch(() => {});
          return null;
        }
        buffer = buffer.subarray(4);
        magicSeen = true;
      }

      let offset = 0;
      while (buffer.length - offset >= 8) {
        const view = new DataView(
          buffer.buffer,
          buffer.byteOffset + offset,
          buffer.length - offset
        );
        const ayahInSurah = view.getUint32(0, true);
        const length = view.getUint32(4, true);

        if (ayahInSurah === 0 && length === 0) {
          void reader.cancel().catch(() => {});
          return cachedAyahs;
        }
        if (buffer.length - offset - 8 < length) break;

        if (length > 0) {
          const bytes = buffer.subarray(offset + 8, offset + 8 + length);
          const absoluteAyah = getAbsoluteAyahNumber(surahNumber, ayahInSurah);
          const cacheKey = audioUrl(reciterId, absoluteAyah);
          await putAudioBytes(cache, cacheKey, bytes.slice().buffer, length);
          knownKeys?.add(cacheKey);
          counters.completed++;
          counters.bytes += length;
          cachedAyahs.add(absoluteAyah);
        }

        offset += 8 + length;
        onProgress();
      }
      if (offset > 0) buffer = buffer.subarray(offset);
    }
  } catch (error) {
    // Storage exhaustion is fatal and must reach the Download Center.
    if (error instanceof AudioStorageError) throw error;
    // Network/read failure mid-stream: keep what was cached; the caller
    // fetches the remainder per-ayah.
    return cachedAyahs;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader already released/cancelled.
    }
  }

  return cachedAyahs;
}

/** Fetch a surah, preferring the bundle; fill any gaps per-ayah. */
async function downloadSurahResilient(
  surahNumber: number,
  reciterId: string,
  cache: Cache,
  counters: PoolCounters,
  onProgress: () => void,
  signal?: AbortSignal,
  knownKeys?: Set<string>,
  missingAbsolute?: number[]
): Promise<void> {
  const targets = missingAbsolute ?? getSurahAyahNumbers(surahNumber);
  if (targets.length === 0) return;

  const cached = await downloadSurahBundle(
    surahNumber,
    reciterId,
    cache,
    counters,
    onProgress,
    signal,
    knownKeys,
    missingAbsolute
  );

  const remaining =
    cached === null ? targets : targets.filter((n) => !cached.has(n));
  if (remaining.length > 0) {
    await downloadAyahsPool(remaining, reciterId, cache, counters, onProgress, signal, knownKeys);
  }
}

// ─── Public API ───

export interface AudioDownloadProgress {
  reciterId: string;
  totalAyahs: number;
  completedAyahs: number;
  failedAyahs: number;
  currentSurah: number;
  totalSurahs: number;
  completedSurahs: number;
  /** Surah numbers whose every ayah is cached (live list for the UI). */
  completedSurahNumbers?: number[];
  isDownloading: boolean;
  bytesDownloaded: number;
  /** 0-100 for single-file downloads that know their size (full-surah MP3). */
  percent?: number;
}

type ProgressCallback = (progress: AudioDownloadProgress) => void;

/** Check if Cache API is available */
export function isCacheAvailable(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

/** Check if a specific ayah audio is cached */
export async function isAyahCached(reciterId: string, absoluteAyah: number): Promise<boolean> {
  if (!isCacheAvailable()) return false;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const resp = await cache.match(audioUrl(reciterId, absoluteAyah));
    return resp !== undefined;
  } catch {
    return false;
  }
}

/** Check if all ayahs of a surah are cached (or the full-surah MP3 is cached) */
export async function isSurahCached(reciterId: string, surahNumber: number): Promise<boolean> {
  if (!isCacheAvailable()) return false;
  try {
    const cache = await caches.open(cacheName(reciterId));
    if (fullSurahReciter(reciterId)) {
      return (await cache.match(fullSurahAudioUrl(reciterId, surahNumber))) !== undefined;
    }
    const ayahNumbers = getSurahAyahNumbers(surahNumber);
    const keys = await cache.keys();
    const cachedUrls = new Set(keys.map(k => k.url));
    return ayahNumbers.every(n => cachedUrls.has(audioUrl(reciterId, n)));
  } catch {
    return false;
  }
}

/** Get count of cached ayahs for a reciter */
export async function getCachedAyahCount(reciterId: string): Promise<number> {
  if (!isCacheAvailable()) return 0;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

/** Get list of fully-cached surah numbers for a reciter */
export async function getCachedSurahs(reciterId: string): Promise<number[]> {
  if (!isCacheAvailable()) return [];
  try {
    const cache = await caches.open(cacheName(reciterId));
    const keys = await cache.keys();
    const cachedUrls = new Set(keys.map(k => k.url));
    const streaming = fullSurahReciter(reciterId);

    const result: number[] = [];
    for (const s of surahs) {
      if (streaming) {
        if (cachedUrls.has(fullSurahAudioUrl(reciterId, s.number))) {
          result.push(s.number);
        }
        continue;
      }
      const ayahNumbers = getSurahAyahNumbers(s.number);
      if (ayahNumbers.every(n => cachedUrls.has(audioUrl(reciterId, n)))) {
        result.push(s.number);
      }
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Get approximate cache size in MB for a reciter.
 *
 * Reads stored byte counts from response metadata (X-Noor-Bytes, or the
 * upstream Content-Length) instead of materializing every blob. Reading 6,236
 * blobs (~820 MB) used to take seconds and made the Download Center look
 * frozen right after a full download. Entries written before this metadata
 * existed fall back to the measured average ayah size.
 */
export async function getAudioCacheSizeMB(reciterId: string): Promise<number> {
  if (!isCacheAvailable()) return 0;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const keys = await cache.keys();
    const reciter = reciters.find(r => r.id === reciterId);
    const avgBytesPerAyah =
      AVG_AYAH_KB_AT_64KBPS * 1024 * (getReciterBitrate(reciter ?? {}) / 64);

    let totalBytes = 0;
    let unknownEntries = 0;
    const BATCH_SIZE = 256;
    for (let i = 0; i < keys.length; i += BATCH_SIZE) {
      const batch = keys.slice(i, i + BATCH_SIZE);
      const sizes = await Promise.all(
        batch.map(async (key): Promise<number | null | undefined> => {
          const resp = await cache.match(key);
          if (!resp) return undefined;
          const raw =
            resp.headers.get('x-noor-bytes') ?? resp.headers.get('content-length');
          const bytes = raw ? Number(raw) : NaN;
          return Number.isFinite(bytes) && bytes > 0 ? bytes : null;
        })
      );
      for (const size of sizes) {
        if (size === undefined) continue;
        if (size === null) unknownEntries++;
        else totalBytes += size;
      }
    }
    totalBytes += unknownEntries * avgBytesPerAyah;
    return Number((totalBytes / (1024 * 1024)).toFixed(1));
  } catch {
    return 0;
  }
}

/** Get a cached audio response as a Blob URL (for playback). Returns null if not cached. */
export async function getCachedAudioBlobUrl(reciterId: string, absoluteAyah: number): Promise<string | null> {
  if (!isCacheAvailable()) return null;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const resp = await cache.match(audioUrl(reciterId, absoluteAyah));
    if (!resp) return null;
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/** Blob URL for a cached full-surah MP3, or null when offline audio is absent. */
export async function getCachedFullSurahBlobUrl(
  reciterId: string,
  surahNumber: number
): Promise<string | null> {
  if (!isCacheAvailable()) return null;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const resp = await cache.match(fullSurahAudioUrl(reciterId, surahNumber));
    if (!resp) return null;
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

/** Delete a single surah's audio from cache (per-ayah files or the full-surah MP3) */
export async function deleteSurahAudio(reciterId: string, surahNumber: number): Promise<void> {
  if (!isCacheAvailable()) return;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const ayahNumbers = getSurahAyahNumbers(surahNumber);
    await Promise.all([
      ...ayahNumbers.map(n => cache.delete(audioUrl(reciterId, n))),
      // Harmless for per-ayah reciters; required for full-surah reciters.
      cache.delete(fullSurahAudioUrl(reciterId, surahNumber)),
    ]);
  } catch {
    // Silently fail
  }
}

/** Delete ALL cached audio for a reciter */
export async function deleteAllAudio(reciterId: string): Promise<void> {
  if (!isCacheAvailable()) return;
  try {
    await caches.delete(cacheName(reciterId));
  } catch {
    // Silently fail
  }
}

/**
 * Download audio for a single surah.
 * Downloads each ayah MP3 and caches it.
 */
export async function downloadSurahAudio(
  surahNumber: number,
  reciterId: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  assertReciterDownloadable(reciterId);

  const ayahNumbers = getSurahAyahNumbers(surahNumber);
  const totalAyahs = ayahNumbers.length;
  const counters: PoolCounters = { completed: 0, failed: 0, bytes: 0 };

  const cache = await caches.open(cacheName(reciterId));

  let lastReportAt = 0;
  const report = (force = false) => {
    const now = Date.now();
    if (!force && now - lastReportAt < 250) return;
    lastReportAt = now;
    const done = counters.completed + counters.failed;
    onProgress?.({
      reciterId,
      totalAyahs,
      completedAyahs: counters.completed,
      failedAyahs: counters.failed,
      currentSurah: surahNumber,
      totalSurahs: 1,
      completedSurahs: done >= totalAyahs ? 1 : 0,
      isDownloading: !signal?.aborted && done < totalAyahs,
      bytesDownloaded: counters.bytes,
    });
  };

  report(true);

  await downloadSurahResilient(
    surahNumber,
    reciterId,
    cache,
    counters,
    () => report(),
    signal
  );

  // Trust the cache, not the optimistic counters. A download that stored
  // fewer ayahs than the surah contains must not be reported as success.
  let cachedCount = counters.completed;
  try {
    const keys = await cache.keys();
    const cachedUrls = new Set(keys.map((k) => k.url));
    cachedCount = ayahNumbers.filter((n) => cachedUrls.has(audioUrl(reciterId, n))).length;
  } catch {
    // Fall back to the counters when the cache cannot be enumerated.
  }
  counters.completed = cachedCount;
  counters.failed = Math.max(0, totalAyahs - cachedCount);
  report(true);

  if (signal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError');
  }

  if (cachedCount < totalAyahs) {
    throw new DownloadIncompleteError('audio', cachedCount, totalAyahs - cachedCount, totalAyahs);
  }
}

/**
 * Download one full-surah MP3 (for reciters that stream a single file per
 * surah) into the same Cache API bucket as per-ayah audio.
 *
 * The response body is teed: one branch feeds `cache.put` while the other is
 * counted for progress, so a 30-100 MB surah is never buffered in memory.
 * Success is decided by re-reading the cache, not by the byte counters. A
 * truncated body (declared Content-Length mismatch or a mid-stream read
 * failure) removes the entry and reports an incomplete download.
 */
export async function downloadFullSurahAudio(
  surahNumber: number,
  reciterId: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  if (!fullSurahReciter(reciterId)) {
    throw new AudioNotDownloadableError();
  }

  const cache = await caches.open(cacheName(reciterId));
  const cacheKey = fullSurahAudioUrl(reciterId, surahNumber);

  let bytes = 0;
  let declaredBytes: number | null = null;
  let lastReportAt = 0;

  const emit = (isDownloading: boolean, force = false) => {
    const now = Date.now();
    if (!force && now - lastReportAt < 250) return;
    lastReportAt = now;
    const percent =
      declaredBytes && declaredBytes > 0
        ? Math.min(99, Math.floor((bytes / declaredBytes) * 100))
        : undefined;
    onProgress?.({
      reciterId,
      totalAyahs: 1,
      completedAyahs: isDownloading ? 0 : 1,
      failedAyahs: 0,
      currentSurah: surahNumber,
      totalSurahs: 1,
      completedSurahs: isDownloading ? 0 : 1,
      isDownloading,
      bytesDownloaded: bytes,
      percent: isDownloading ? percent : 100,
    });
  };

  emit(true, true);

  const response = await fetch(cacheKey, {
    signal,
    headers: { Accept: 'audio/mpeg' },
  });
  if (!response.ok || !response.body) {
    throw new DownloadIncompleteError('audio', 0, 1, 1);
  }

  const declared = Number(response.headers.get('content-length'));
  declaredBytes = Number.isFinite(declared) && declared > 0 ? declared : null;

  const [cacheBody, progressBody] = response.body.tee();

  const put = cache
    .put(cacheKey, new Response(cacheBody, { headers: new Headers(response.headers) }))
    .catch((error: unknown) => {
      if (isQuotaError(error)) throw new AudioStorageError();
      throw error;
    });
  // The reader can fail first; surface the put failure when awaited below
  // instead of letting it become an unhandled rejection.
  put.catch(() => {});

  const reader = progressBody.getReader();
  try {
    while (true) {
      if (signal?.aborted) {
        throw new DOMException('Download cancelled', 'AbortError');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        bytes += value.byteLength;
        emit(true);
      }
    }
  } catch (error) {
    // Let the cache write settle (it fails too when the body died) so quota
    // errors still win over the generic read failure.
    await put.catch(() => {});
    if (signal?.aborted) throw new DOMException('Download cancelled', 'AbortError');
    throw error;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Reader already released.
    }
  }

  await put;

  if (declaredBytes !== null && bytes !== declaredBytes) {
    await cache.delete(cacheKey).catch(() => {});
    throw new DownloadIncompleteError('audio', 0, 1, 1);
  }

  // Trust the cache: the entry must be readable before reporting success.
  if (!(await cache.match(cacheKey))) {
    throw new DownloadIncompleteError('audio', 0, 1, 1);
  }

  emit(false, true);
}

/**
 * Download audio for the entire Quran (all 114 surahs).
 * Skips ayahs that are already cached; a second pass retries transient
 * failures so the user does not have to press "Download Remaining" manually.
 */
export async function downloadFullQuranAudio(
  reciterId: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  assertReciterDownloadable(reciterId);

  // Ask the browser to keep this cache under storage pressure. Called before
  // the first await so the click's user activation is still valid.
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Best effort — persistence is not guaranteed.
    }
  }

  const totalSurahs = surahs.length;
  let totalAyahs = 0;
  for (const s of surahs) totalAyahs += s.numberOfAyahs;

  const cache = await caches.open(cacheName(reciterId));
  const existingKeys = new Set((await cache.keys()).map(k => k.url));

  let cachedAyahs = 0;
  const completedSurahNumbers = new Set<number>();

  // Snapshot what is already cached: partial surahs still need their missing
  // ayahs, fully cached ones are skipped entirely.
  for (const s of surahs) {
    const nums = getSurahAyahNumbers(s.number);
    let cachedCount = 0;
    for (const n of nums) {
      if (existingKeys.has(audioUrl(reciterId, n))) cachedCount++;
    }
    cachedAyahs += cachedCount;
    if (cachedCount === nums.length) completedSurahNumbers.add(s.number);
  }

  let failedAyahs = 0;
  let bytesDownloaded = 0;

  let lastReportAt = 0;
  /** `live` carries the in-flight surah's counters so progress moves smoothly. */
  const emit = (
    currentSurah: number,
    live: PoolCounters | null,
    force = false,
    finished = false
  ) => {
    const now = Date.now();
    if (!force && now - lastReportAt < 250) return;
    lastReportAt = now;
    onProgress?.({
      reciterId,
      totalAyahs,
      completedAyahs: cachedAyahs + (live?.completed ?? 0),
      failedAyahs: failedAyahs + (live?.failed ?? 0),
      currentSurah,
      totalSurahs,
      completedSurahs: completedSurahNumbers.size,
      completedSurahNumbers: [...completedSurahNumbers],
      isDownloading:
        !finished &&
        !signal?.aborted &&
        completedSurahNumbers.size < totalSurahs,
      bytesDownloaded: bytesDownloaded + (live?.bytes ?? 0),
    });
  };

  emit(1, null, true);

  // Fill surah by surah; a second pass retries whatever failed transiently.
  // Without any progress in the first pass the upstream is unusable, so a
  // retry would only waste minutes.
  const MAX_PASSES = 2;
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    if (signal?.aborted) break;

    for (const surah of surahs) {
      if (signal?.aborted) break;
      if (completedSurahNumbers.has(surah.number)) continue;

      const ayahNumbers = getSurahAyahNumbers(surah.number);
      const missing = ayahNumbers.filter(
        (n) => !existingKeys.has(audioUrl(reciterId, n))
      );

      if (missing.length === 0) {
        completedSurahNumbers.add(surah.number);
        emit(surah.number, null, true);
        continue;
      }

      const counters: PoolCounters = { completed: 0, failed: 0, bytes: 0 };
      await downloadSurahResilient(
        surah.number,
        reciterId,
        cache,
        counters,
        () => emit(surah.number, counters),
        signal,
        existingKeys,
        missing
      );

      cachedAyahs += counters.completed;
      failedAyahs += counters.failed;
      bytesDownloaded += counters.bytes;

      // Only mark the surah complete when every ayah is actually in the
      // cache — the old code incremented regardless, which hid failures.
      if (ayahNumbers.every((n) => existingKeys.has(audioUrl(reciterId, n)))) {
        completedSurahNumbers.add(surah.number);
      }
      emit(surah.number, null, true);
    }

    const allComplete = completedSurahNumbers.size === totalSurahs;
    if (allComplete || signal?.aborted) break;
    if (completedSurahNumbers.size === 0) break;

    if (pass < MAX_PASSES - 1) {
      // Brief pause so a transient upstream hiccup can recover.
      emit(surahs[0].number, null, true);
      await new Promise((resolve) => setTimeout(resolve, 1500));
      if (signal?.aborted) break;
    }
  }

  // Reconcile counters with what is actually in the cache before deciding
  // success: transient failures that a retry pass recovered must not turn a
  // complete download into a failure, and optimistic counters must not turn
  // an incomplete one into a success.
  try {
    const finalKeys = new Set((await cache.keys()).map((k) => k.url));
    cachedAyahs = 0;
    completedSurahNumbers.clear();
    for (const s of surahs) {
      const nums = getSurahAyahNumbers(s.number);
      let cachedCount = 0;
      for (const n of nums) {
        if (finalKeys.has(audioUrl(reciterId, n))) cachedCount++;
      }
      cachedAyahs += cachedCount;
      if (cachedCount === nums.length) completedSurahNumbers.add(s.number);
    }
    failedAyahs = totalAyahs - cachedAyahs;
  } catch {
    // Keep the counters when the cache cannot be enumerated.
  }

  emit(114, null, true, true);

  if (signal?.aborted) {
    throw new DOMException('Download cancelled', 'AbortError');
  }

  if (completedSurahNumbers.size < totalSurahs) {
    throw new DownloadIncompleteError(
      'audio',
      completedSurahNumbers.size,
      totalSurahs - completedSurahNumbers.size,
      totalSurahs
    );
  }
}