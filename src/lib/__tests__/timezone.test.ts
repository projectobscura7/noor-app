import { describe, expect, it } from 'vitest';
import {
  dateFromKey,
  getTimeZoneOffsetHours,
  lookupTimeZone,
  millisecondsUntilNextMidnight,
  normalizeTimeZone,
  todayKeyInZone,
  zonedClock,
} from '@/lib/timezone';

describe('timezone helpers', () => {
  it('accepts IANA zones and rejects arbitrary strings', () => {
    expect(normalizeTimeZone('Asia/Baku')).toBe('Asia/Baku');
    expect(normalizeTimeZone(' UTC ')).toBe('UTC');
    expect(normalizeTimeZone('Not/AZone')).toBeNull();
    expect(normalizeTimeZone('')).toBeNull();
    expect(normalizeTimeZone(null)).toBeNull();
  });

  it('derives DST-aware UTC offsets', () => {
    expect(getTimeZoneOffsetHours('UTC')).toBe(0);
    expect(getTimeZoneOffsetHours('Asia/Baku')).toBe(4);
    expect(getTimeZoneOffsetHours('Asia/Kolkata')).toBe(5.5);
    expect(getTimeZoneOffsetHours('Asia/Kathmandu')).toBe(5.75);
    expect(getTimeZoneOffsetHours('America/New_York', new Date('2026-01-15T12:00:00Z'))).toBe(-5);
    expect(getTimeZoneOffsetHours('America/New_York', new Date('2026-07-15T12:00:00Z'))).toBe(-4);
    expect(getTimeZoneOffsetHours('Not/AZone')).toBeNull();
  });

  it('returns clock minutes and seconds in the target zone', () => {
    const at = new Date('2026-01-15T10:30:45Z');
    expect(zonedClock(at, 'UTC')).toEqual({ minutes: 630, seconds: 45 });
    expect(zonedClock(at, 'Asia/Baku')).toEqual({ minutes: 870, seconds: 45 });
    expect(zonedClock(at, 'Asia/Kolkata')).toEqual({ minutes: 960, seconds: 45 });
    expect(zonedClock(at, 'Not/AZone')).toBeNull();
  });

  it('looks up the zone for manual city coordinates', async () => {
    await expect(lookupTimeZone(40.4093, 49.8671)).resolves.toBe('Asia/Baku');
    await expect(lookupTimeZone(41.7151, 44.8271)).resolves.toBe('Asia/Tbilisi');
    await expect(lookupTimeZone(Number.NaN, 0)).resolves.toBeNull();
  });

  it('keys today by the location zone, not the device zone', () => {
    const instant = new Date('2026-11-20T12:00:00Z');
    expect(todayKeyInZone('Pacific/Kiritimati', instant)).toBe('2026-11-21');
    expect(todayKeyInZone('Pacific/Honolulu', instant)).toBe('2026-11-20');
    expect(todayKeyInZone('UTC', instant)).toBe('2026-11-20');
    expect(todayKeyInZone('Not/AZone', instant)).toBe(todayKeyInZone(null, instant));
  });

  it('parses valid date keys only', () => {
    const date = dateFromKey('2026-11-21');
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(10);
    expect(date?.getDate()).toBe(21);
    expect(dateFromKey('2026-02-30')).toBeNull();
    expect(dateFromKey('21-11-2026')).toBeNull();
  });

  it('schedules the next midnight in the target zone', () => {
    // 10:00 UTC is 14:00 in Baku → 10 hours until midnight + 5s margin.
    const delay = millisecondsUntilNextMidnight(
      'Asia/Baku',
      new Date('2026-11-20T10:00:00Z')
    );
    expect(delay).toBe(10 * 60 * 60 * 1000 + 5000);
  });
});
