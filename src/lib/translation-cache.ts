/**
 * Client-side IndexedDB cache for Quran translations.
 * Enables instant (offline-capable) surah loading after first download.
 */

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

/** Fetch with retries, exponential backoff and a 10s timeout. */
async function fetchWithRetry(url: string, retries = 2, timeoutMs = 10000): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (res.ok || attempt === retries) return res;
      // Upstream rate limit / transient outage — back off before retrying.
      // Honour Retry-After when present (seconds).
      const retryAfter = Number(res.headers.get('retry-after'));
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 5000)
        : 500 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, delay));
    } catch {
      if (attempt === retries) throw new Error('Network error');
      await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
    } finally {
      clearTimeout(timer);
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

/** Max cached surah records (114 surahs × ~4 editions fits) */
const MAX_ENTRIES = 500;
/** Expire entries older than 90 days */
const TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Save a surah translation to IndexedDB with eviction policy */
export async function cacheSurah(surahNumber: number, edition: string, data: CachedSurah): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({ id: storeKey(surahNumber, edition), data, cachedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Evict expired + overflow entries (best effort, async)
    void evictStaleEntries(db);
  } catch {
    // Silently fail
  }
}

/** Remove expired entries and oldest entries when over MAX_ENTRIES */
async function evictStaleEntries(db: IDBDatabase): Promise<void> {
  try {
    const all = await new Promise<Array<{ id: string; cachedAt: number }>>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => resolve([]);
    });

    const now = Date.now();
    const stale = all.filter(e => now - e.cachedAt > TTL_MS).map(e => e.id);
    // Oldest entries to remove if still over cap
    const sorted = all
      .filter(e => now - e.cachedAt <= TTL_MS)
      .sort((a, b) => a.cachedAt - b.cachedAt);
    const overflow = sorted.slice(0, Math.max(0, sorted.length - MAX_ENTRIES)).map(e => e.id);
    const toRemove = new Set([...stale, ...overflow]);

    if (toRemove.size === 0) return;

    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    for (const id of toRemove) store.delete(id);
  } catch {
    // Best effort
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
 * then only fetches missing ones. Marks as fully downloaded in localStorage.
 */
export async function downloadTranslation(
  edition: string,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<void> {
  const total = 114;

  // Quick pre-scan: get ALL cached entries in one IndexedDB read
  let missing: number[] = [];
  try {
    const db = await openDB();
    const allEntries = await new Promise<{ id: string }[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result || []) as { id: string }[]);
      req.onerror = () => resolve([]);
    });
    const cachedSet = new Set(allEntries.map(e => e.id));
    missing = [];
    for (let s = 1; s <= 114; s++) {
      if (!cachedSet.has(storeKey(s, edition))) {
        missing.push(s);
      }
    }
  } catch {
    // If IndexedDB fails, assume everything is missing
    missing = Array.from({ length: 114 }, (_, i) => i + 1);
  }

  const alreadyHad = total - missing.length;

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

  // Report initial progress
  let completed = alreadyHad;
  let failed = 0;

  const report = () => {
    onProgress?.({
      translationId: edition,
      total,
      completed,
      failed,
      isDownloading: completed + failed < total,
    });
  };

  report();

  // Download only missing surahs in small batches. Keep the burst gentle:
  // the upstream gateway rate-limits aggressive bulk downloads (429s).
  const batchSize = 3;
  for (let i = 0; i < missing.length; i += batchSize) {
    if (signal?.aborted) {
      report();
      return;
    }

    const batch = missing.slice(i, i + batchSize);
    const results = await Promise.allSettled(
      batch.map(async (surahNum) => {
        // Use the server proxy instead of hitting api.alquran.cloud directly:
        // the upstream rate-limits bulk client downloads (hundreds of requests
        // → 503s in the console), while the proxy caches each surah server-side
        // and at the CDN.
        const proxyPath = `/api/quran/surah?path=${encodeURIComponent(`surah/${surahNum}/${edition}`)}`;
        const res = await fetchWithRetry(proxyPath);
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

    report();

    if (i + batchSize < missing.length) {
      await new Promise(r => setTimeout(r, 250));
    }
  }

  // Mark as fully downloaded if all succeeded
  if (failed === 0 && completed >= total) {
    markFullyDownloaded(edition);
  }

  report();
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