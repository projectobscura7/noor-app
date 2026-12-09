/**
 * Local-first Quran reading plans.
 *
 * A plan is a fixed number of days; each day maps to a contiguous slice of the
 * 6,236 ayahs. Portions are computed from the canonical surah table, so the
 * plan always covers the whole Quran exactly once regardless of plan length.
 * The active plan lives in the persisted Quran store; this module stays pure
 * and is covered by unit tests.
 */
import { surahs } from '@/data/surahs';

/** Total ayahs in the Quran (6236), derived from the surah table. */
export const TOTAL_QURAN_AYAHS = surahs.reduce((sum, surah) => sum + surah.numberOfAyahs, 0);

export interface ReadingPlanOption {
  id: '30' | '60' | '90';
  days: number;
}

export const READING_PLANS: readonly ReadingPlanOption[] = [
  { id: '30', days: 30 },
  { id: '60', days: 60 },
  { id: '90', days: 90 },
];

export interface ActiveReadingPlan {
  planDays: number;
  /** ISO timestamp of when the plan was started. */
  startedAt: string;
  /** Last change (start / day completed / ended); used for cross-device merge. */
  updatedAt: string;
  /** Set when the reader ended the plan; synced so every device stops showing it. */
  endedAt?: string;
  /** 1-based day numbers the reader marked complete. */
  completedDays: number[];
}

/** True while a plan is active (exists and was not ended). */
export function isPlanActive(
  plan: ActiveReadingPlan | null | undefined
): plan is ActiveReadingPlan {
  return Boolean(plan && !plan.endedAt);
}

export interface ReadingPortion {
  /** 1-based day within the plan. */
  day: number;
  ayahs: number;
  /** 1-based global ayah numbers (inclusive). */
  startAbsolute: number;
  endAbsolute: number;
  startSurah: number;
  startAyah: number;
  endSurah: number;
  endAyah: number;
}

/** Ayahs before each surah, indexed by surahNumber - 1. */
const CUMULATIVE_AYAHS: number[] = (() => {
  let sum = 0;
  return surahs.map((surah) => {
    const before = sum;
    sum += surah.numberOfAyahs;
    return before;
  });
})();

function absoluteToSurahAyah(absolute: number): { surah: number; ayah: number } {
  for (let i = CUMULATIVE_AYAHS.length - 1; i >= 0; i--) {
    if (absolute > CUMULATIVE_AYAHS[i]) {
      return { surah: i + 1, ayah: absolute - CUMULATIVE_AYAHS[i] };
    }
  }
  return { surah: 1, ayah: absolute };
}

/**
 * The contiguous slice for `day` in a plan of `planDays`. Returns null for an
 * invalid plan/day or a day past the end of the Quran (only possible with
 * absurdly long plans; the three shipped plans cover every ayah).
 */
export function portionForDay(planDays: number, day: number): ReadingPortion | null {
  if (!Number.isInteger(planDays) || planDays <= 0) return null;
  if (!Number.isInteger(day) || day < 1 || day > planDays) return null;

  const perDay = Math.ceil(TOTAL_QURAN_AYAHS / planDays);
  const startAbsolute = (day - 1) * perDay + 1;
  if (startAbsolute > TOTAL_QURAN_AYAHS) return null;

  const endAbsolute = Math.min(TOTAL_QURAN_AYAHS, day * perDay);
  const start = absoluteToSurahAyah(startAbsolute);
  const end = absoluteToSurahAyah(endAbsolute);

  return {
    day,
    ayahs: endAbsolute - startAbsolute + 1,
    startAbsolute,
    endAbsolute,
    startSurah: start.surah,
    startAyah: start.ayah,
    endSurah: end.surah,
    endAyah: end.ayah,
  };
}

/** First day not marked complete, or null when the plan is finished. */
export function nextPlanDay(plan: ActiveReadingPlan): number | null {
  const completed = new Set(plan.completedDays);
  for (let day = 1; day <= plan.planDays; day++) {
    if (!completed.has(day)) return day;
  }
  return null;
}
