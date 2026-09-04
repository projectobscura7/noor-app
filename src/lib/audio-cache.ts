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

/** Estimate size in MB for a surah's audio at 128kbps (~50 KB avg per ayah MP3). */
export function estimateSurahSizeMB(surahNumber: number): number {
  const count = surahs[surahNumber - 1].numberOfAyahs;
  // Average ayah MP3 at 128kbps is ~50 KB
  return Number(((count * 50 * 1024) / (1024 * 1024)).toFixed(1));
}

/** Estimate total Quran size in MB. */
export function estimateFullQuranSizeMB(): number {
  return Number(((6236 * 50 * 1024) / (1024 * 1024)).toFixed(0));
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

  let completedAyahs = 0;
  let failedAyahs = 0;
  let bytesDownloaded = 0;

  const cache = await caches.open(cacheName(reciterId));

  const report = () => {
    onProgress?.({
      reciterId,
      totalAyahs,
      completedAyahs,
      failedAyahs,
      currentSurah: surahNumber,
      totalSurahs: 1,
      completedSurahs: completedAyahs + failedAyahs >= totalAyahs ? 1 : 0,
      isDownloading: completedAyahs + failedAyahs < totalAyahs,
      bytesDownloaded,
    });
  };

  report();

  // Download in batches of 12 (parallelized for speed)
  const batchSize = 12;
  for (let i = 0; i < ayahNumbers.length; i += batchSize) {
    if (signal?.aborted) {
      report();
      return;
    }

    const batch = ayahNumbers.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (ayahNum) => {
        const cacheKey = audioUrl(reciterId, ayahNum);
        const resp = await fetch(fetchUrl(reciterId, ayahNum));
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        // Clone to cache (response can only be consumed once)
        await cache.put(cacheKey, resp.clone());
        // Count bytes from the clone
        const blob = await resp.blob();
        bytesDownloaded += blob.size;
        completedAyahs++;
      })
    );

    for (const r of results) {
      if (r.status === 'rejected') failedAyahs++;
    }

    report();
  }

  // Evict oldest entries if over cap
  await pruneAudioCache(reciterId);

  report();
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

  let completedAyahs = 0;
  let failedAyahs = 0;
  let completedSurahs = 0;
  let bytesDownloaded = 0;

  const cache = await caches.open(cacheName(reciterId));
  const existingKeys = new Set((await cache.keys()).map(k => k.url));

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

  const report = (currentSurah: number) => {
    onProgress?.({
      reciterId,
      totalAyahs,
      completedAyahs,
      failedAyahs,
      currentSurah,
      totalSurahs,
      completedSurahs,
      isDownloading: completedSurahs + failedAyahs < totalSurahs ||
        (signal ? !signal.aborted : true),
      bytesDownloaded,
    });
  };

  report(1);

  // Download surah by surah
  for (const surah of surahs) {
    if (signal?.aborted) {
      report(surah.number);
      return;
    }

    const ayahNumbers = getSurahAyahNumbers(surah.number);

    // Check if fully cached already
    const allCached = ayahNumbers.every(n => existingKeys.has(audioUrl(reciterId, n)));
    if (allCached) continue;

    // Download missing ayahs
    const missing = ayahNumbers.filter(n => !existingKeys.has(audioUrl(reciterId, n)));

    const batchSize = 12;
    for (let i = 0; i < missing.length; i += batchSize) {
      if (signal?.aborted) {
        report(surah.number);
        return;
      }

      const batch = missing.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map(async (ayahNum) => {
          const cacheKey = audioUrl(reciterId, ayahNum);
          const resp = await fetch(fetchUrl(reciterId, ayahNum));
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          await cache.put(cacheKey, resp.clone());
          existingKeys.add(cacheKey); // Track so we don't re-download
          const blob = await resp.blob();
          bytesDownloaded += blob.size;
          completedAyahs++;
        })
      );

      for (const r of results) {
        if (r.status === 'rejected') failedAyahs++;
      }

      report(surah.number);
    }

    completedSurahs++;
    report(surah.number);
  }

  // Evict oldest entries if over cap
  await pruneAudioCache(reciterId);

  report(114);
}