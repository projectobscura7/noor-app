/**
 * Persistent memorization progress.
 *
 * The practice screen keeps its word-reveal state in memory, so leaving the
 * view lost which ayahs had been completed. This module stores the completed
 * ayah numbers per surah in localStorage, with a defensive parser so corrupt or
 * older payloads never break the screen.
 */
import { getSurahByNumber } from '@/data/surahs';

const STORAGE_KEY = 'noor-memorization-v1';

export interface SurahProgress {
  /** In-surah ayah numbers completed at least once. */
  completed: number[];
  updatedAt: string;
}

export interface MemorizationProgress {
  version: 1;
  surahs: Record<string, SurahProgress>;
}

export function emptyProgress(): MemorizationProgress {
  return { version: 1, surahs: {} };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Parse a stored payload, dropping anything malformed or out of range. */
export function parseProgress(raw: string | null): MemorizationProgress {
  if (!raw) return emptyProgress();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.surahs)) {
      return emptyProgress();
    }
    const surahs: Record<string, SurahProgress> = {};
    for (const [key, value] of Object.entries(parsed.surahs)) {
      const surah = Number(key);
      if (!Number.isInteger(surah) || surah < 1 || surah > 114) continue;
      if (!isRecord(value) || !Array.isArray(value.completed)) continue;
      const completed = [...new Set(
        value.completed.filter(
          (ayah): ayah is number => Number.isInteger(ayah) && (ayah as number) > 0
        )
      )].sort((a, b) => a - b);
      if (completed.length === 0) continue;
      surahs[String(surah)] = {
        completed,
        updatedAt:
          typeof value.updatedAt === 'string' ? value.updatedAt : new Date(0).toISOString(),
      };
    }
    return { version: 1, surahs };
  } catch {
    return emptyProgress();
  }
}

export function completedAyahsFor(progress: MemorizationProgress, surah: number): number[] {
  return progress.surahs[String(surah)]?.completed ?? [];
}

export interface MemorizationSummary {
  /** Ayahs completed across every surah. */
  totalAyahs: number;
  /** Surahs with at least one completed ayah. */
  surahsTouched: number;
  /** Surahs whose every ayah is complete. */
  completedSurahs: number;
}

/** Aggregate the stored progress for the statistics screen. */
export function summarizeMemorization(progress: MemorizationProgress): MemorizationSummary {
  let totalAyahs = 0;
  let surahsTouched = 0;
  let completedSurahs = 0;

  for (const [key, value] of Object.entries(progress.surahs)) {
    totalAyahs += value.completed.length;
    surahsTouched += 1;
    const surah = getSurahByNumber(Number(key));
    if (surah && value.completed.length >= surah.numberOfAyahs) completedSurahs += 1;
  }

  return { totalAyahs, surahsTouched, completedSurahs };
}

/** Mark an ayah complete. Returns the same object when it already was. */
export function markAyahComplete(
  progress: MemorizationProgress,
  surah: number,
  ayah: number,
  now: Date = new Date()
): MemorizationProgress {
  const current = completedAyahsFor(progress, surah);
  if (current.includes(ayah)) return progress;
  return {
    ...progress,
    surahs: {
      ...progress.surahs,
      [String(surah)]: {
        completed: [...current, ayah].sort((a, b) => a - b),
        updatedAt: now.toISOString(),
      },
    },
  };
}

/** Forget one surah's progress (used by an explicit reset). */
export function clearSurahProgress(
  progress: MemorizationProgress,
  surah: number
): MemorizationProgress {
  if (!(String(surah) in progress.surahs)) return progress;
  const surahs = { ...progress.surahs };
  delete surahs[String(surah)];
  return { ...progress, surahs };
}

function defaultStorage(): Storage | undefined {
  try {
    return typeof window !== 'undefined' ? window.localStorage : undefined;
  } catch {
    return undefined;
  }
}

export function loadMemorizationProgress(storage: Storage | undefined = defaultStorage()): MemorizationProgress {
  if (!storage) return emptyProgress();
  try {
    return parseProgress(storage.getItem(STORAGE_KEY));
  } catch {
    return emptyProgress();
  }
}

export function saveMemorizationProgress(
  progress: MemorizationProgress,
  storage: Storage | undefined = defaultStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Storage may be unavailable (private mode); practice still works.
  }
}
