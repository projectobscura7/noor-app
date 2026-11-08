/**
 * Audio download & cache service using the Cache API.
 * Stores per-ayah MP3 files so they can be played offline.
 *
 * Cache name per reciter:  quran-audio-{reciterId}
 * Each entry is cached under its CDN URL as key.
 */

import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';
import { surahs, reciters } from '@/data/surahs';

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
 * Average ayah MP3 is ~80 KB at 64 kbps (measured from live CDN bundles:
 * 28–147 KB per ayah depending on surah length). The old 50 KB figure was
 * taken from the 128 kbps assumption and understated the download by ~2×.
 */
const AVG_AYAH_KB_AT_64KBPS = 80;

/** Nominal bitrate for size estimates: explicit CDN quality or the folder name. */
export function getReciterBitrate(reciter: { quality?: number; folder?: string }): number {
  if (reciter.quality) return reciter.quality;
  const match = reciter.folder?.match(/(\d+)kbps/i);
  return match ? Number(match[1]) : 64;
}

/** Estimate size in MB for a surah's audio (defaults to 64 kbps). */
export function estimateSurahSizeMB(surahNumber: number, bitrateKbps = 64): number {
  const count = surahs[surahNumber - 1].numberOfAyahs;
  const bytes = count * AVG_AYAH_KB_AT_64KBPS * 1024 * (bitrateKbps / 64);
  return Number((bytes / (1024 * 1024)).toFixed(1));
}

/** Estimate total Quran size in MB (defaults to 64 kbps). */
export function estimateFullQuranSizeMB(bitrateKbps = 64): number {
  const bytes = 6236 * AVG_AYAH_KB_AT_64KBPS * 1024 * (bitrateKbps / 64);
  return Number((bytes / (1024 * 1024)).toFixed(0));
}

// ─── Cache API helpers ───
function cacheName(reciterId: string) {
  return `quran-audio-${reciterId}`;
}

/** Max cached ayahs per reciter — full Quran is ~6236, keeps ~80% */
const MAX_ENTRIES_PER_RECITER = 5000;

/**
 * Evict oldest entries when a reciter's cache exceeds the cap.
 * Cache API keys are insertion-ordered, so the oldest are at the front.
 */
export async function pruneAudioCache(reciterId: string): Promise<void> {
  if (!isCacheAvailable()) return;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const keys = await cache.keys();
    if (keys.length <= MAX_ENTRIES_PER_RECITER) return;
    const excess = keys.length - MAX_ENTRIES_PER_RECITER;
    const toRemove = keys.slice(0, excess);
    await Promise.all(toRemove.map(k => cache.delete(k)));
  } catch {
    // Best effort
  }
}

function getReciterQuality(reciterId: string): number {
  return reciters.find(r => r.id === reciterId)?.quality || 128;
}

function getReciterFolder(reciterId: string): string | undefined {
  return reciters.find(r => r.id === reciterId)?.folder;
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
        const resp = await fetch(fetchUrl(reciterId, ayahNum));
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const cloned = resp.clone();
        const blob = await resp.blob();
        await cache.put(cacheKey, cloned);
        knownKeys?.add(cacheKey);
        counters.completed++;
        counters.bytes += blob.size;
      } catch {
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
          await cache.put(
            cacheKey,
            new Response(bytes.slice().buffer, {
              headers: { 'Content-Type': 'audio/mpeg' },
            })
          );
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
  } catch {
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
  isDownloading: boolean;
  bytesDownloaded: number;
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

/** Check if all ayahs of a surah are cached */
export async function isSurahCached(reciterId: string, surahNumber: number): Promise<boolean> {
  if (!isCacheAvailable()) return false;
  try {
    const cache = await caches.open(cacheName(reciterId));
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

    const result: number[] = [];
    for (const s of surahs) {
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

/** Get approximate cache size in MB for a reciter */
export async function getAudioCacheSizeMB(reciterId: string): Promise<number> {
  if (!isCacheAvailable()) return 0;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const keys = await cache.keys();
    let totalBytes = 0;
    for (const key of keys) {
      const resp = await cache.match(key);
      if (resp) {
        const blob = await resp.blob();
        totalBytes += blob.size;
      }
    }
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

/** Delete a single surah's audio from cache */
export async function deleteSurahAudio(reciterId: string, surahNumber: number): Promise<void> {
  if (!isCacheAvailable()) return;
  try {
    const cache = await caches.open(cacheName(reciterId));
    const ayahNumbers = getSurahAyahNumbers(surahNumber);
    await Promise.all(ayahNumbers.map(n => cache.delete(audioUrl(reciterId, n))));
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

  // Evict oldest entries if over cap
  await pruneAudioCache(reciterId);

  report(true);
}

/**
 * Download audio for the entire Quran (all 114 surahs).
 * Skips already-cached surahs.
 */
export async function downloadFullQuranAudio(
  reciterId: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  const totalSurahs = 114;
  let totalAyahs = 0;
  for (const s of surahs) totalAyahs += s.numberOfAyahs;

  const cache = await caches.open(cacheName(reciterId));
  const existingKeys = new Set((await cache.keys()).map(k => k.url));

  let completedAyahs = 0;
  let failedAyahs = 0;
  let completedSurahs = 0;
  let bytesDownloaded = 0;

  // Count already-cached ayahs
  for (const s of surahs) {
    const nums = getSurahAyahNumbers(s.number);
    const cachedCount = nums.filter(n => existingKeys.has(audioUrl(reciterId, n))).length;
    if (cachedCount === nums.length) {
      completedSurahs++;
      completedAyahs += nums.length;
    } else {
      completedAyahs += cachedCount; // partial credit
    }
  }

  let lastReportAt = 0;
  /** `live` carries the in-flight surah's counters so progress moves smoothly. */
  const emit = (currentSurah: number, live: PoolCounters | null, force = false) => {
    const now = Date.now();
    if (!force && now - lastReportAt < 250) return;
    lastReportAt = now;
    const totalCompleted = completedAyahs + (live?.completed ?? 0);
    const totalFailed = failedAyahs + (live?.failed ?? 0);
    const totalBytes = bytesDownloaded + (live?.bytes ?? 0);
    const allDone = completedSurahs + totalFailed >= totalSurahs;
    onProgress?.({
      reciterId,
      totalAyahs,
      completedAyahs: totalCompleted,
      failedAyahs: totalFailed,
      currentSurah,
      totalSurahs,
      completedSurahs,
      isDownloading: !signal?.aborted && !allDone,
      bytesDownloaded: totalBytes,
    });
  };

  emit(1, null, true);

  // Download surah by surah (per-surah progress stays readable), with a
  // parallel worker pool inside each surah.
  for (const surah of surahs) {
    if (signal?.aborted) break;

    const ayahNumbers = getSurahAyahNumbers(surah.number);

    // Check if fully cached already
    const allCached = ayahNumbers.every(n => existingKeys.has(audioUrl(reciterId, n)));
    if (allCached) continue;

    const missing = ayahNumbers.filter(n => !existingKeys.has(audioUrl(reciterId, n)));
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

    completedAyahs += counters.completed;
    failedAyahs += counters.failed;
    bytesDownloaded += counters.bytes;

    completedSurahs++;
    emit(surah.number, null, true);
  }

  // Evict oldest entries if over cap
  await pruneAudioCache(reciterId);

  emit(114, null, true);
}