/**
 * Client-side IndexedDB cache for Quran translations.
 * Enables instant (offline-capable) surah loading after first download.
 */

import { DownloadIncompleteError } from '@/lib/download-errors';

const DB_NAME = 'quran-translation-cache';
const DB_VERSION = 1;
const STORE_NAME = 'translations';
const META_STORE = 'meta';

// ─── Persistent "fully downloaded" tracker (localStorage, instant) ───
const LS_KEY = 'quran-fully-downloaded';

function getFullyDownloaded(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

function markFullyDownloaded(edition: string) {
  const set = getFullyDownloaded();
  set.add(edition);
  localStorage.setItem(LS_KEY, JSON.stringify([...set]));
}

function removeFullyDownloaded(edition?: string) {
  if (edition) {
    const set = getFullyDownloaded();
    set.delete(edition);
    localStorage.setItem(LS_KEY, JSON.stringify([...set]));
  } else {
    localStorage.removeItem(LS_KEY);
  }
}

/** Instant check — no IndexedDB needed */
export function isTranslationFullyCached(edition: string): boolean {
  return getFullyDownloaded().has(edition);
}

function abortError(): DOMException {
  return new DOMException('Download cancelled', 'AbortError');
}

/** Resolve after `ms`, rejecting immediately when the caller aborts. */
function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Fetch with retries, exponential backoff and a 10s per-attempt timeout.
 * A caller abort always wins over retry logic: it rejects with AbortError
 * instead of being retried or reported as a network failure.
 */
async function fetchWithRetry(
  url: string,
  retries = 2,
  timeoutMs = 10000,
  signal?: AbortSignal
): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw abortError();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onCallerAbort = () => controller.abort();
    signal?.addEventListener('abort', onCallerAbort, { once: true });
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok || attempt === retries) return res;
      // Upstream rate limit / transient outage — back off before retrying.
      // Honour Retry-After when present (seconds).
      const retryAfter = Number(res.headers.get('retry-after'));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 5000)
        : 500 * 2 ** attempt;
      await delay(wait, signal);
    } catch {
      if (signal?.aborted) throw abortError();
      if (attempt === retries) throw new Error('Network error');
      await delay(500 * 2 ** attempt, signal);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onCallerAbort);
    }
  }
  throw new Error('Fetch failed');
}

export interface CachedSurah {
  surahNumber: number;
  edition: string;
  ayahs: Array<{
    number: number;
    text: string;
    numberInSurah: number;
    juz: number;
    manzil: number;
    page: number;
    ruku: number;
    hizbQuarter: number;
    sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
  }>;
}

export interface DownloadProgress {
  translationId: string;
  total: number;
  completed: number;
  failed: number;
  isDownloading: boolean;
}

type ProgressCallback = (progress: DownloadProgress) => void;

let dbInstance: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      dbInstance = request.result;
      resolve(dbInstance);
    };
    request.onerror = () => reject(request.error);
  });
}

function storeKey(surahNumber: number, edition: string): string {
  return `${surahNumber}:${edition}`;
}

/** Get a cached surah translation from IndexedDB */
export async function getCachedSurah(surahNumber: number, edition: string): Promise<CachedSurah | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(storeKey(surahNumber, edition));
      req.onsuccess = () => resolve(req.result?.data || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/**
 * Max cached surah records. Readers keep up to 5 active translations plus the
 * Arabic text, i.e. 684 records; the old 500-entry cap silently evicted part
 * of a set the user had explicitly downloaded. Leave headroom for editions
 * the reader selected earlier.
 */
const MAX_ENTRIES = 114 * 8; // 912
/**
 * Byte budget for the whole store. The entry cap alone cannot bound IndexedDB
 * growth: 912 records of a footnote-heavy edition can be far larger than a
 * complete Quran text (some editions run 10-20 MB). 64 MiB keeps ~8 editions
 * of typical size while still guaranteeing a ceiling.
 */
const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
/**
 * Conservative per-record estimate for entries written before `bytes` was
 * stored. Unknown legacy sizes are assumed to sit near a typical surah record
 * instead of re-serializing every payload during the background scan.
 */
const LEGACY_ENTRY_BYTES = 64 * 1024;
/** Expire entries older than 90 days */
const TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** Amortize the expensive whole-store eviction scan. */
const EVICTION_CHECK_EVERY = 32;

let writesSinceEviction = 0;
let evictionInFlight: Promise<void> | null = null;

/** UTF-8 byte size of the record payload (the same measure getCacheSize uses). */
function estimateEntryBytes(data: CachedSurah): number {
  try {
    return new Blob([JSON.stringify(data)]).size;
  } catch {
    return LEGACY_ENTRY_BYTES;
  }
}

function countEntries(db: IDBDatabase): Promise<number> {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(0);
  });
}

/** Save a surah translation to IndexedDB with eviction policy */
export async function cacheSurah(surahNumber: number, edition: string, data: CachedSurah): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        id: storeKey(surahNumber, edition),
        data,
        cachedAt: Date.now(),
        bytes: estimateEntryBytes(data),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Counting keys is cheap; the full scan only runs over the cap or once
    // every few dozen writes. Firing it in the background keeps downloads at
    // speed, and the shared promise collapses concurrent triggers.
    writesSinceEviction++;
    const overCap = (await countEntries(db)) > MAX_ENTRIES;
    if (overCap || writesSinceEviction >= EVICTION_CHECK_EVERY) {
      writesSinceEviction = 0;
      void runEviction(db, edition);
    }
  } catch {
    // Silently fail
  }
}

function runEviction(db: IDBDatabase, protectedEdition?: string): Promise<void> {
  if (!evictionInFlight) {
    evictionInFlight = evictTranslations({ db, protectedEdition })
      .catch(() => {
        // Best effort
      })
      .finally(() => {
        evictionInFlight = null;
      });
  }
  return evictionInFlight;
}

export interface EvictTranslationsOptions {
  db?: IDBDatabase;
  maxEntries?: number;
  /** Total byte budget for all cached payloads. */
  maxBytes?: number;
  ttlMs?: number;
  /** Fixed clock for tests. */
  now?: number;
  /** Edition currently downloading — never evict it. */
  protectedEdition?: string;
}

/**
 * Remove TTL-expired records, then evict whole oldest editions until the
 * cache is within both `maxEntries` and `maxBytes`. Editions are never
 * partially evicted: a half-evicted edition would keep its "fully downloaded"
 * flag while missing surahs. Partial editions go before complete ones; the
 * in-flight edition is protected. Any edition that loses a record also loses
 * its flag.
 */
export async function evictTranslations(options: EvictTranslationsOptions = {}): Promise<void> {
  const db = options.db ?? (await openDB());
  const maxEntries = options.maxEntries ?? MAX_ENTRIES;
  const maxBytes = options.maxBytes ?? MAX_TOTAL_BYTES;
  const ttlMs = options.ttlMs ?? TTL_MS;
  const now = options.now ?? Date.now();

  const entries = await new Promise<Array<{ id: string; cachedAt?: number; bytes?: number }>>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => resolve([]);
  });

  const toRemove = new Set<string>();
  const touchedEditions = new Set<string>();
  const editions = new Map<
    string,
    { ids: string[]; oldestAt: number; complete: boolean; bytes: number }
  >();

  for (const entry of entries) {
    if (typeof entry.id !== 'string') continue;
    const cachedAt = typeof entry.cachedAt === 'number' ? entry.cachedAt : 0;
    const bytes =
      typeof entry.bytes === 'number' && Number.isFinite(entry.bytes) && entry.bytes > 0
        ? entry.bytes
        : LEGACY_ENTRY_BYTES;
    const separator = entry.id.indexOf(':');
    const edition = separator >= 0 ? entry.id.slice(separator + 1) : entry.id;

    if (now - cachedAt > ttlMs) {
      toRemove.add(entry.id);
      touchedEditions.add(edition);
      continue;
    }

    const group = editions.get(edition) ?? {
      ids: [],
      oldestAt: Number.POSITIVE_INFINITY,
      complete: isTranslationFullyCached(edition),
      bytes: 0,
    };
    group.ids.push(entry.id);
    group.bytes += bytes;
    if (cachedAt < group.oldestAt) group.oldestAt = cachedAt;
    editions.set(edition, group);
  }

  let remainingCount = 0;
  let remainingBytes = 0;
  for (const group of editions.values()) {
    remainingCount += group.ids.length;
    remainingBytes += group.bytes;
  }

  // Partial editions are cheaper to lose than fully downloaded ones; among
  // equals, the oldest edition goes first.
  const candidates = [...editions.entries()]
    .filter(([edition]) => edition !== options.protectedEdition)
    .sort((a, b) => {
      if (a[1].complete !== b[1].complete) return a[1].complete ? 1 : -1;
      return a[1].oldestAt - b[1].oldestAt;
    });

  for (const [edition, group] of candidates) {
    if (remainingCount <= maxEntries && remainingBytes <= maxBytes) break;
    for (const id of group.ids) toRemove.add(id);
    touchedEditions.add(edition);
    remainingCount -= group.ids.length;
    remainingBytes -= group.bytes;
  }

  if (toRemove.size === 0) return;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of toRemove) store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  for (const edition of touchedEditions) removeFullyDownloaded(edition);
}

/**
 * Surah numbers actually present in IndexedDB for an edition.
 * `null` means the read itself failed (storage unavailable).
 */
async function getCachedSurahNumbers(edition: string): Promise<Set<number> | null> {
  try {
    const db = await openDB();
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    const suffix = `:${edition}`;
    const cached = new Set<number>();
    for (const key of keys) {
      if (typeof key !== 'string' || !key.endsWith(suffix)) continue;
      const surahNumber = Number(key.slice(0, -suffix.length));
      if (Number.isInteger(surahNumber) && surahNumber >= 1 && surahNumber <= 114) {
        cached.add(surahNumber);
      }
    }
    return cached;
  } catch {
    return null;
  }
}

/** Get total cache size estimate */
export async function getCacheSize(): Promise<{ entries: number; sizeMB: string }> {
  try {
    const db = await openDB();
    return new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const all = req.result || [];
        const jsonStr = JSON.stringify(all);
        const sizeMB = (new Blob([jsonStr]).size / (1024 * 1024)).toFixed(1);
        resolve({ entries: all.length, sizeMB });
      };
      req.onerror = () => resolve({ entries: 0, sizeMB: '0' });
    });
  } catch {
    return { entries: 0, sizeMB: '0' };
  }
}

/** Delete all cached data for a specific translation edition */
export async function deleteTranslation(edition: string): Promise<void> {
  removeFullyDownloaded(edition);
  // ReaderView historically stored the Arabic text under this alias.
  const editions = edition === 'quran-uthmani'
    ? new Set([edition, 'quran-uthmani-cache'])
    : new Set([edition]);
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      // Delete all entries matching this edition
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          const key = cursor.key as string;
          if ([...editions].some((e) => key.endsWith(`:${e}`))) {
            cursor.delete();
          }
          cursor.continue();
        } else {
          resolve();
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Silently fail
  }
}

/** Clear all cached translations */
export async function clearCache(): Promise<void> {
  removeFullyDownloaded(); // Clear the fast-check tracker too
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Silently fail
  }
}

/**
 * Background download all 114 surahs for a given translation edition.
 * SMART: Pre-scans cache in one pass to count already-downloaded surahs,
 * then only fetches missing ones. Marks as fully downloaded only after
 * verifying that all 114 records are actually stored.
 *
 * Cancellation and partial failures throw (`AbortError`,
 * `DownloadIncompleteError`) — callers must never report success for them.
 * Entries fetched before the failure stay cached so a retry resumes.
 */
export async function downloadTranslation(
  edition: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  const total = 114;

  // Quick pre-scan: only keys are read, not the (large) cached payloads.
  let missing: number[] = [];
  let db: IDBDatabase | null = null;
  try {
    db = await openDB();
  } catch {
    // IndexedDB unavailable — the download below will fail honestly.
  }
  const cachedBefore = await getCachedSurahNumbers(edition);
  if (cachedBefore) {
    for (let s = 1; s <= total; s++) {
      if (!cachedBefore.has(s)) missing.push(s);
    }
  } else {
    // If IndexedDB fails, assume everything is missing
    missing = Array.from({ length: total }, (_, i) => i + 1);
  }

  // Make room before adding another 114 records so this download cannot
  // trigger the eviction policy against itself. The full scan is expensive,
  // so only run it when the incoming records would actually exceed the cap.
  if (db && missing.length > 0) {
    try {
      const existing = await countEntries(db);
      if (existing + missing.length > MAX_ENTRIES) {
        await evictTranslations({ db, protectedEdition: edition });
      }
    } catch {
      // Best effort — downloads still work when eviction cannot run.
    }
  }

  let completed = total - missing.length;
  let failed = 0;
  let verifiedComplete = false;

  // If nothing missing, mark as fully downloaded and report done
  if (missing.length === 0) {
    markFullyDownloaded(edition);
    onProgress?.({
      translationId: edition,
      total,
      completed: total,
      failed: 0,
      isDownloading: false,
    });
    return;
  }

  const report = (isDownloading: boolean) => {
    onProgress?.({
      translationId: edition,
      total,
      completed,
      failed,
      isDownloading,
    });
  };

  report(true);

  try {
    // Download only missing surahs in small batches. Keep the burst gentle:
    // the upstream gateway rate-limits aggressive bulk downloads (429s).
    const batchSize = 3;
    for (let i = 0; i < missing.length; i += batchSize) {
      if (signal?.aborted) break;

      const batch = missing.slice(i, i + batchSize);
      const results = await Promise.allSettled(
        batch.map(async (surahNum) => {
          // Use the server proxy instead of hitting api.alquran.cloud directly:
          // the upstream rate-limits bulk client downloads (hundreds of requests
          // → 503s in the console), while the proxy caches each surah server-side
          // and at the CDN.
          const proxyPath = `/api/quran/surah?path=${encodeURIComponent(`surah/${surahNum}/${edition}`)}`;
          const res = await fetchWithRetry(proxyPath, 2, 10000, signal);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (json.code === 200 && json.data) {
            await cacheSurah(surahNum, edition, json.data);
            completed++;
          } else {
            throw new Error('Invalid response');
          }
        })
      );

      for (const r of results) {
        if (r.status === 'rejected') failed++;
      }

      report(true);

      if (i + batchSize < missing.length) {
        await delay(250, signal);
      }
    }
  } finally {
    // The counters are only optimistic bookkeeping; verify what is actually
    // stored before announcing completion or leaving progress mid-flight.
    let cachedCount: number | null = null;
    try {
      cachedCount = (await getCachedSurahNumbers(edition))?.size ?? null;
    } catch {
      cachedCount = null;
    }
    if (cachedCount !== null) {
      completed = cachedCount;
      failed = Math.max(0, total - cachedCount);
      verifiedComplete = cachedCount === total;
    }
    onProgress?.({
      translationId: edition,
      total,
      completed,
      failed,
      isDownloading: false,
    });
  }

  if (signal?.aborted) throw abortError();

  if (verifiedComplete) {
    markFullyDownloaded(edition);
    return;
  }

  throw new DownloadIncompleteError('translation', completed, failed, total);
}

/**
 * Try to load surah data from cache for all translation IDs.
 * Returns the cached translations array (may be partial if not all cached).
 */
export async function getCachedTranslations(
  surahNumber: number,
  translationIds: string[]
): Promise<{ id: string; data: CachedSurah }[]> {
  const results = await Promise.all(
    translationIds.map(async (id) => {
      const cached = await getCachedSurah(surahNumber, id);
      return cached ? { id, data: cached } : null;
    })
  );
  return results.filter((r): r is { id: string; data: CachedSurah } => r !== null);
}