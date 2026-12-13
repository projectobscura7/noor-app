/**
 * Monthly prayer timetable (pure).
 *
 * The home screen's monthly view is computed locally with the same calculator
 * the push scheduler and offline fallback use, so a 30-day table costs no API
 * requests and respects the selected method, Asr school and timezone offset.
 */
import {
  getPrayerTimes,
  type AsrMethod,
  type PrayerTimes,
} from './prayer-times';

export interface MonthPrayerRow {
  /** Day of the month (1-based). */
  day: number;
  date: Date;
  times: PrayerTimes;
}

export interface MonthPrayerOptions {
  year: number;
  /** Zero-based month, matching `Date.getMonth()`. */
  month: number;
  latitude: number;
  longitude: number;
  timezone: number;
  methodId: string;
  asrMethod: AsrMethod;
}

export function buildMonthPrayerRows(options: MonthPrayerOptions): MonthPrayerRow[] {
  const { year, month, latitude, longitude, timezone, methodId, asrMethod } = options;
  // Day 0 of the next month is the last day of this one.
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const rows: MonthPrayerRow[] = [];

  for (let day = 1; day <= daysInMonth; day++) {
    // Local noon keeps the date stable for every timezone the app serves.
    const date = new Date(year, month, day, 12);
    rows.push({
      day,
      date,
      times: getPrayerTimes({
        date,
        latitude,
        longitude,
        timezone,
        methodId,
        asrMethod,
      }),
    });
  }

  return rows;
}
