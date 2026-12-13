import { describe, expect, it } from 'vitest';
import { buildMonthPrayerRows } from '@/lib/prayer-month';

const BAKU = {
  latitude: 40.4093,
  longitude: 49.8671,
  timezone: 4,
  methodId: 'mwl',
  asrMethod: "Shafi'i" as const,
};

describe('buildMonthPrayerRows', () => {
  it('returns one row per day of a 31-day month', () => {
    const rows = buildMonthPrayerRows({ ...BAKU, year: 2026, month: 0 });
    expect(rows).toHaveLength(31);
    expect(rows[0].day).toBe(1);
    expect(rows.at(-1)?.day).toBe(31);
    expect(rows.map((row) => row.day)).toEqual(
      Array.from({ length: 31 }, (_, index) => index + 1)
    );
  });

  it('handles February in a leap year', () => {
    expect(buildMonthPrayerRows({ ...BAKU, year: 2028, month: 1 })).toHaveLength(29);
    expect(buildMonthPrayerRows({ ...BAKU, year: 2026, month: 1 })).toHaveLength(28);
  });

  it('returns formatted times for every prayer', () => {
    const [row] = buildMonthPrayerRows({ ...BAKU, year: 2026, month: 5 });
    expect(Object.keys(row.times).sort()).toEqual(
      ['asr', 'dhuhr', 'fajr', 'isha', 'maghrib', 'sunrise'].sort()
    );
    for (const value of Object.values(row.times)) {
      expect(value).toMatch(/^\d{1,2}:\d{2}\s?(AM|PM)$/);
    }
  });

  it('keeps the requested calendar dates', () => {
    const rows = buildMonthPrayerRows({ ...BAKU, year: 2026, month: 11 });
    expect(rows[0].date.getFullYear()).toBe(2026);
    expect(rows[0].date.getMonth()).toBe(11);
    expect(rows[0].date.getDate()).toBe(1);
  });
});
