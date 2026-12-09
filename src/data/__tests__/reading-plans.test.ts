import { describe, expect, it } from 'vitest';
import {
  READING_PLANS,
  TOTAL_QURAN_AYAHS,
  nextPlanDay,
  portionForDay,
  type ActiveReadingPlan,
} from '@/data/reading-plans';

describe('reading plan data', () => {
  it('derives the canonical 6,236 ayahs from the surah table', () => {
    expect(TOTAL_QURAN_AYAHS).toBe(6236);
  });

  it.each(READING_PLANS.map((plan) => plan.days))(
    'a %i-day plan covers every ayah exactly once, in order',
    (planDays) => {
      let previousEnd = 0;
      let total = 0;

      for (let day = 1; day <= planDays; day++) {
        const portion = portionForDay(planDays, day);
        expect(portion).not.toBeNull();
        if (!portion) return;

        expect(portion.day).toBe(day);
        expect(portion.startAbsolute).toBe(previousEnd + 1);
        expect(portion.ayahs).toBe(portion.endAbsolute - portion.startAbsolute + 1);
        expect(portion.endAbsolute).toBeGreaterThanOrEqual(portion.startAbsolute);

        previousEnd = portion.endAbsolute;
        total += portion.ayahs;
      }

      expect(previousEnd).toBe(TOTAL_QURAN_AYAHS);
      expect(total).toBe(TOTAL_QURAN_AYAHS);
    }
  );

  it('starts at Al-Fatihah 1 and ends at An-Nas 6', () => {
    for (const plan of READING_PLANS) {
      const first = portionForDay(plan.days, 1);
      const last = portionForDay(plan.days, plan.days);

      expect(first).toMatchObject({ startSurah: 1, startAyah: 1 });
      expect(last).toMatchObject({ endSurah: 114, endAyah: 6 });
    }
  });

  it('maps the day-30 boundary to the correct surah and ayah', () => {
    const portion = portionForDay(30, 30);
    expect(portion).not.toBeNull();
    // Day 30 is the tail of the Quran (208-ayah days: 6033..6236).
    expect(portion!.startAbsolute).toBe(6033);
    expect(portion!.endAbsolute).toBe(6236);
    expect(portion!.endSurah).toBe(114);
  });

  it('rejects invalid plans and days', () => {
    expect(portionForDay(0, 1)).toBeNull();
    expect(portionForDay(-30, 1)).toBeNull();
    expect(portionForDay(30.5, 1)).toBeNull();
    expect(portionForDay(30, 0)).toBeNull();
    expect(portionForDay(30, 31)).toBeNull();
    expect(portionForDay(30, 1.5)).toBeNull();
  });
});

describe('nextPlanDay', () => {
  const plan = (completedDays: number[]): ActiveReadingPlan => ({
    planDays: 5,
    startedAt: '2026-12-09T00:00:00.000Z',
    updatedAt: '2026-12-09T00:00:00.000Z',
    completedDays,
  });

  it('returns the first incomplete day', () => {
    expect(nextPlanDay(plan([]))).toBe(1);
    expect(nextPlanDay(plan([1, 2]))).toBe(3);
    // Completing out of order does not skip an earlier day.
    expect(nextPlanDay(plan([1, 3]))).toBe(2);
  });

  it('returns null when every day is complete', () => {
    expect(nextPlanDay(plan([1, 2, 3, 4, 5]))).toBeNull();
  });
});
