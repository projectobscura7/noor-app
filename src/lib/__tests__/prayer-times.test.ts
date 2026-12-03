/**
 * Prayer-time calculation tests.
 *
 * These are invariant/behaviour tests rather than frozen snapshots: the
 * library is a spherical-trigonometry model, so we assert ordering, the
 * documented method parameters, timezone/longitude invariants and the
 * formatting/next-prayer contracts. That catches regressions (wrong angle,
 * swapped before/after-noon flag, timezone ignored) without pinning values
 * that legitimately vary with rounding.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_ASR_METHOD,
  DEFAULT_METHOD_ID,
  PRAYER_METHODS,
  formatPrayerTime,
  getNextPrayer,
  getPrayerTimes,
  getPrayerTimes24,
  prayerTimeToMinutes,
} from '@/lib/prayer-times';

/** Baku — the app's default location (UTC+4). */
const BAKU = { latitude: 40.4093, longitude: 49.8671, timezone: 4 } as const;
const SUMMER = new Date(2026, 5, 15); // 15 June 2026 (local construction)
const WINTER = new Date(2026, 11, 15); // 15 December 2026

function secondsOfDay(total: number): number {
  return ((total % 86400) + 86400) % 86400;
}

function toMinutes(value: string): number {
  const [clock, period] = value.split(' ');
  const [h, m] = clock.split(':').map(Number);
  const hour = period === 'PM' && h !== 12 ? h + 12 : period === 'AM' && h === 12 ? 0 : h;
  return hour * 60 + m;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('method catalogue', () => {
  it('exposes every documented calculation method with unique ids', () => {
    expect(PRAYER_METHODS).toHaveLength(12);
    expect(new Set(PRAYER_METHODS.map((m) => m.id)).size).toBe(PRAYER_METHODS.length);
    for (const method of PRAYER_METHODS) {
      expect(method.name).toBeTruthy();
      expect(method.shortName).toBeTruthy();
      expect(typeof method.fajrAngle).toBe('number');
      expect(method.description).toBeTruthy();
    }
    // Umm al-Qura is the one interval-based method (90 min after Maghrib).
    const ummAlQura = PRAYER_METHODS.find((m) => m.id === 'umm_al_qura')!;
    expect(ummAlQura.ishaAngle).toBeNull();
    expect(ummAlQura.ishaMinutes).toBe(90);
    expect(DEFAULT_METHOD_ID).toBe('mwl');
    expect(DEFAULT_ASR_METHOD).toBe("Shafi'i");
  });
});

describe('formatPrayerTime', () => {
  it('converts upstream 12-hour values to 24-hour when requested', () => {
    expect(formatPrayerTime('1:05 PM', true)).toBe('13:05');
    expect(formatPrayerTime('12:05 PM', true)).toBe('12:05');
    expect(formatPrayerTime('12:05 AM', true)).toBe('00:05');
    expect(formatPrayerTime('11:59 PM', true)).toBe('23:59');
    expect(formatPrayerTime('9:07 AM', true)).toBe('09:07');
  });

  it('leaves 12-hour mode, empty and malformed values untouched', () => {
    expect(formatPrayerTime('1:05 PM', false)).toBe('1:05 PM');
    expect(formatPrayerTime('', true)).toBe('');
    expect(formatPrayerTime('not-a-time', true)).toBe('not-a-time');
    // A bare 24-hour value has no AM/PM marker: hours pass through, minutes pad.
    expect(formatPrayerTime('1:05', true)).toBe('01:05');
  });
});

describe('prayerTimeToMinutes', () => {
  it('handles 24-hour and 12-hour clocks without shifting 12 PM', () => {
    expect(prayerTimeToMinutes('13:05')).toBe(13 * 60 + 5);
    expect(prayerTimeToMinutes('1:05 PM')).toBe(13 * 60 + 5);
    expect(prayerTimeToMinutes('12:51 PM')).toBe(12 * 60 + 51);
    expect(prayerTimeToMinutes('12:05 AM')).toBe(5);
    expect(prayerTimeToMinutes('6:31 AM')).toBe(6 * 60 + 31);
  });

  it('accepts the Arabic period markers and malformed input', () => {
    expect(prayerTimeToMinutes('1:05 م')).toBe(13 * 60 + 5);
    expect(prayerTimeToMinutes('12:05 ص')).toBe(5);
    expect(prayerTimeToMinutes(undefined)).toBe(0);
    expect(prayerTimeToMinutes('')).toBe(0);
    expect(prayerTimeToMinutes('nope')).toBe(0);
  });
});

describe('getPrayerTimes', () => {
  it('returns six formatted times in chronological order', () => {
    const times = getPrayerTimes({ ...BAKU, date: SUMMER });
    expect(Object.keys(times)).toEqual(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']);

    const minutes = Object.values(times).map((value) => {
      expect(value).toMatch(/^(?:[1-9]|1[0-2]):[0-5]\d (?:AM|PM)$/);
      return toMinutes(value);
    });

    for (let i = 1; i < minutes.length; i++) {
      expect(minutes[i]).toBeGreaterThan(minutes[i - 1]);
    }
  });

  it('matches the Aladhan reference for Baku (MWL, Shafi’i) within one minute', () => {
    // Reference: api.aladhan.com/v1/timings/<date>?latitude=40.4093&
    // longitude=49.8671&method=3&school=0 (MWL). Fetched 2026-12-02.
    const references = [
      {
        date: SUMMER,
        minutes: [3 * 60 + 5, 5 * 60 + 10, 12 * 60 + 41, 16 * 60 + 40, 20 * 60 + 12, 22 * 60 + 8],
      },
      {
        date: WINTER,
        minutes: [6 * 60 + 18, 7 * 60 + 56, 12 * 60 + 36, 14 * 60 + 57, 17 * 60 + 15, 18 * 60 + 48],
      },
    ] as const;

    for (const reference of references) {
      const times = getPrayerTimes({ ...BAKU, date: reference.date, methodId: 'mwl' });
      const actual = Object.values(times).map(toMinutes);
      actual.forEach((minute, index) => {
        // formatTime floors to the minute, so never more than 59 s below.
        expect(Math.abs(minute - reference.minutes[index])).toBeLessThanOrEqual(1);
      });
    }
  });

  it('is seasonal: summer Fajr is earlier than winter Fajr on the clock', () => {
    const summer = getPrayerTimes24({ ...BAKU, date: SUMMER });
    const winter = getPrayerTimes24({ ...BAKU, date: WINTER });
    expect(summer.fajr24).toBeLessThan(winter.fajr24);
    expect(summer.isha24).toBeGreaterThan(winter.isha24);
  });

  it('applies the Hanafi asr shadow factor (later than Shafi’i)', () => {
    const shafii = getPrayerTimes24({ ...BAKU, date: SUMMER, asrMethod: "Shafi'i" });
    const hanafi = getPrayerTimes24({ ...BAKU, date: SUMMER, asrMethod: 'Hanafi' });
    expect(hanafi.asr24).toBeGreaterThan(shafii.asr24);
    // Hanafi Asr cannot reach Maghrib.
    expect(hanafi.asr24).toBeLessThan(hanafi.maghrib24);
  });

  it('honours the method angles: ISNA’s 15° Isha is earlier than MWL’s 17°', () => {
    const mwl = getPrayerTimes24({ ...BAKU, date: SUMMER, methodId: 'mwl' });
    const isna = getPrayerTimes24({ ...BAKU, date: SUMMER, methodId: 'isna' });
    expect(isna.isha24).toBeLessThan(mwl.isha24);
  });

  it('uses the 90-minute Isha interval for Umm al-Qura', () => {
    const times = getPrayerTimes24({ ...BAKU, date: SUMMER, methodId: 'umm_al_qura' });
    expect(secondsOfDay(times.isha24 - times.maghrib24)).toBe(90 * 60);
  });

  it('falls back to MWL for an unknown method id', () => {
    const unknown = getPrayerTimes({ ...BAKU, date: SUMMER, methodId: 'no-such-method' });
    const mwl = getPrayerTimes({ ...BAKU, date: SUMMER, methodId: 'mwl' });
    expect(unknown).toEqual(mwl);
  });

  it('shifts every time by one hour per timezone step (mod midnight)', () => {
    const plusFour = getPrayerTimes24({ ...BAKU, date: SUMMER, timezone: 4 });
    const plusFive = getPrayerTimes24({ ...BAKU, date: SUMMER, timezone: 5 });
    for (const key of ['fajr24', 'sunrise24', 'dhuhr24', 'asr24', 'maghrib24', 'isha24'] as const) {
      expect(secondsOfDay(plusFive[key] - plusFour[key])).toBe(3600);
    }
  });

  it('moves solar noon when longitude changes by 15°', () => {
    const east = getPrayerTimes24({ ...BAKU, date: SUMMER, longitude: 49.8671 });
    const west = getPrayerTimes24({ ...BAKU, date: SUMMER, longitude: 34.8671 });
    // 15° west is one hour later on the clock.
    expect(secondsOfDay(west.dhuhr24 - east.dhuhr24)).toBe(3600);
  });

  it('produces finite times at high latitudes (clamping guard)', () => {
    const times = getPrayerTimes24({
      date: SUMMER,
      latitude: 70,
      longitude: 20,
      timezone: 1,
      methodId: 'jakim',
    });
    for (const value of Object.values(times)) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(86400);
    }
  });

  it('works for January (Julian date month <= 2 branch)', () => {
    const times = getPrayerTimes({ ...BAKU, date: new Date(2026, 0, 10) });
    expect(times.fajr).toMatch(/AM$/);
    expect(times.isha).toMatch(/PM$/);
  });
});

describe('getNextPrayer', () => {
  const times = {
    fajr: '3:00 AM',
    sunrise: '5:00 AM',
    dhuhr: '12:00 PM',
    asr: '3:30 PM',
    maghrib: '6:00 PM',
    isha: '10:00 PM',
  };

  function atUtc(hour: number, minute: number) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 5, 15, hour, minute, 0)));
  }

  it('returns Fajr before dawn', () => {
    atUtc(0, 0);
    expect(getNextPrayer(times, { timezone: 0 })).toEqual({
      name: 'Fajr',
      time: '3:00 AM',
      timeUntil: '3h 0m',
    });
  });

  it('returns the next prayer with hour/minute formatting', () => {
    atUtc(4, 30);
    expect(getNextPrayer(times, { timezone: 0 })).toEqual({
      name: 'Sunrise',
      time: '5:00 AM',
      timeUntil: '30m',
    });
  });

  it('uses the selected location zone instead of the device zone', () => {
    // 08:00 UTC is 12:00 in UTC+4 — Dhuhr is not strictly after "now", so Asr.
    atUtc(8, 0);
    expect(getNextPrayer(times, { timezone: 4 }).name).toBe('Asr');
    // The same instant in UTC+0 is 08:00, so Dhuhr is next.
    expect(getNextPrayer(times, { timezone: 0 }).name).toBe('Dhuhr');
  });

  it('wraps to tomorrow after Isha', () => {
    atUtc(23, 0);
    expect(getNextPrayer(times, { timezone: 0 })).toEqual({
      name: 'Fajr',
      time: '3:00 AM',
      timeUntil: 'Tomorrow',
    });
  });
});
