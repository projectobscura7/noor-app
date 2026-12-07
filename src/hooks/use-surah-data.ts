'use client';

import { useQuery, type QueryClient } from '@tanstack/react-query';
import {
  cacheSurah,
  getCachedSurah,
  getCachedTranslations,
  type CachedSurah,
} from '@/lib/translation-cache';
import type { SurahData } from '@/lib/quran-types';

const SURAH_TIMEOUT_MS = 20_000;
const SURAH_GC_TIME_MS = 30 * 60_000;

export interface SurahTranslation {
  id: string;
  data: SurahData;
}

export interface SurahBundle {
  data: SurahData;
  translations: SurahTranslation[];
  translation: SurahData | null;
}

export class SurahFetchError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'SurahFetchError';
    this.status = status;
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (typeof error === 'object' &&
      error !== null &&
      'name' in error &&
      (error as { name?: unknown }).name === 'AbortError')
  );
}

/** Accept the current settings shape (array or legacy single string). */
export function resolveTranslationIds(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(String).filter(Boolean);
  }
  if (typeof value === 'string' && value.length > 0) {
    return [value];
  }
  return ['en.sahih'];
}

export function surahQueryKey(surahNumber: number, translationIds: string[]) {
  return ['surah', surahNumber, translationIds.join(',')] as const;
}

/**
 * Cached rows use `surahNumber`; API rows use `number`. Both must have a
 * non-empty ayah list — an empty cached/upstream payload is not usable.
 */
export function isUsableSurah(value: unknown, surahNumber: number): value is SurahData {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as {
    number?: unknown;
    surahNumber?: unknown;
    ayahs?: unknown;
  };
  const rowNumber =
    typeof candidate.number === 'number'
      ? candidate.number
      : typeof candidate.surahNumber === 'number'
        ? candidate.surahNumber
        : null;
  if (rowNumber !== null && rowNumber !== surahNumber) return false;
  return Array.isArray(candidate.ayahs) && candidate.ayahs.length > 0;
}

export function linkAbortSignal(parent: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  const abortFromParent = () => controller.abort(parent?.reason);

  if (parent?.aborted) {
    controller.abort(parent.reason);
  } else {
    parent?.addEventListener('abort', abortFromParent, { once: true });
  }

  const timer = setTimeout(() => {
    controller.abort(new DOMException('Surah request timed out', 'TimeoutError'));
  }, timeoutMs);

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', abortFromParent);
    },
  };
}

function orderTranslations(
  translationIds: string[],
  cached: SurahTranslation[],
  fetched: SurahTranslation[]
): SurahTranslation[] {
  const byId = new Map<string, SurahTranslation>();
  for (const translation of [...cached, ...fetched]) {
    byId.set(translation.id, translation);
  }
  return translationIds
    .map((id) => byId.get(id))
    .filter((translation): translation is SurahTranslation => Boolean(translation));
}

interface SurahDetailPayload {
  code?: unknown;
  data?: unknown;
  translations?: unknown;
  translation?: unknown;
}

function parseSurahPayload(payload: unknown, surahNumber: number) {
  if (!payload || typeof payload !== 'object') return null;
  const body = payload as SurahDetailPayload;
  if (body.code !== 200 || !isUsableSurah(body.data, surahNumber)) return null;

  const translations: SurahTranslation[] = Array.isArray(body.translations)
    ? body.translations.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') return [];
        const row = entry as { id?: unknown; data?: unknown };
        if (typeof row.id !== 'string' || !isUsableSurah(row.data, surahNumber)) {
          return [];
        }
        return [{ id: row.id, data: row.data }];
      })
    : [];

  return {
    data: body.data,
    translations,
    translation: translations[0]?.data ?? null,
  };
}

/**
 * IndexedDB-first surah loader shared by the reader query and prefetches.
 * The caller's abort signal is linked to a 20s timeout so navigation and
 * unmounts cancel upstream work instead of leaving a stale request running.
 */
export async function fetchSurahData(
  surahNumber: number,
  translationIds: string[],
  signal?: AbortSignal
): Promise<SurahBundle> {
  const request = linkAbortSignal(signal, SURAH_TIMEOUT_MS);

  try {
    const cachedTranslations: SurahTranslation[] = (
      await getCachedTranslations(surahNumber, translationIds)
    ).flatMap((translation) =>
      isUsableSurah(translation.data, surahNumber)
        ? [{ id: translation.id, data: translation.data as unknown as SurahData }]
        : []
    );

    const cachedIds = new Set(cachedTranslations.map((translation) => translation.id));
    const missingIds = translationIds.filter((id) => !cachedIds.has(id));

    const arabicCachedRaw =
      (await getCachedSurah(surahNumber, 'quran-uthmani')) ??
      (await getCachedSurah(surahNumber, 'quran-uthmani-cache'));
    const arabicCached = isUsableSurah(arabicCachedRaw, surahNumber)
      ? (arabicCachedRaw as unknown as SurahData)
      : null;

    // Everything is already on the device: no network at all.
    if (missingIds.length === 0 && arabicCached) {
      const translations = orderTranslations(translationIds, cachedTranslations, []);
      return {
        data: arabicCached,
        translations,
        translation: translations[0]?.data ?? null,
      };
    }

    // Missing translations but cached Arabic: the request still needs the
    // missing editions, and a failure can fall back to the cached Arabic.
    const requestedTranslations = missingIds.length > 0 ? missingIds : ['en.sahih'];
    const url = `/api/quran/surah/${surahNumber}?edition=quran-uthmani&translations=${requestedTranslations.join(',')}`;

    const result = await (async () => {
      try {
        const response = await fetch(url, { signal: request.signal });
        if (!response.ok) {
          throw new SurahFetchError(`Failed to fetch surah ${surahNumber}`, response.status);
        }
        const parsed = parseSurahPayload(await response.json(), surahNumber);
        if (!parsed) {
          throw new SurahFetchError(`Invalid surah payload for ${surahNumber}`, 502);
        }
        return parsed;
      } catch (error) {
        if (isAbortError(error)) throw error;
        // Offline / upstream failure: render the downloaded Arabic text with
        // whatever translations are already cached instead of failing.
        if (!arabicCached) throw error;
        return null;
      }
    })();

    if (!result) {
      if (!arabicCached) {
        throw new SurahFetchError(`Surah ${surahNumber} is unavailable`, 502);
      }
      const translations = orderTranslations(translationIds, cachedTranslations, []);
      return {
        data: arabicCached,
        translations,
        translation: translations[0]?.data ?? null,
      };
    }

    cacheSurah(surahNumber, 'quran-uthmani', result.data as unknown as CachedSurah);
    for (const translation of result.translations) {
      cacheSurah(surahNumber, translation.id, translation.data as unknown as CachedSurah);
    }

    const translations = orderTranslations(
      translationIds,
      cachedTranslations,
      result.translations
    );

    return {
      data: result.data,
      translations,
      translation: translations[0]?.data ?? null,
    };
  } finally {
    request.cleanup();
  }
}

export function useSurahData(surahNumber: number, translationIds: string[]) {
  return useQuery({
    queryKey: surahQueryKey(surahNumber, translationIds),
    queryFn: ({ signal }) => fetchSurahData(surahNumber, translationIds, signal),
    // The query function can satisfy the request from IndexedDB, so do not let
    // the browser's offline flag pause it before that fast path runs.
    networkMode: 'always',
    gcTime: SURAH_GC_TIME_MS,
    // Keep the previous ayahs while only the translation selection changes;
    // never show the previous surah under a new surah header.
    placeholderData: (previousData, previousQuery) =>
      previousQuery?.queryKey[1] === surahNumber ? previousData : undefined,
    retry: (failureCount, error) =>
      failureCount < 1 &&
      !isAbortError(error) &&
      !(
        error instanceof SurahFetchError &&
        error.status !== null &&
        error.status < 500
      ),
  });
}

/** Warm a surah before the reader switches to it; failures are silent. */
export function prefetchSurahData(
  queryClient: QueryClient,
  surahNumber: number,
  translationIds: string[]
) {
  if (surahNumber < 1 || surahNumber > 114) return;
  void queryClient
    .prefetchQuery({
      queryKey: surahQueryKey(surahNumber, translationIds),
      queryFn: ({ signal }) => fetchSurahData(surahNumber, translationIds, signal),
      networkMode: 'always',
      gcTime: SURAH_GC_TIME_MS,
      staleTime: 60_000,
      retry: 0,
    })
    .catch(() => {});
}
