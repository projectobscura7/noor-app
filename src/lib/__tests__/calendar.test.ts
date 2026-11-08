import { describe, expect, it } from 'vitest';
import {
  generateCalendarGrid,
  gregorianToHijri,
  ISLAMIC_EVENTS,
  type IslamicEvent,
} from '@/lib/hijri-date';
import {
  formatGregorianFull,
  formatGregorianMonth,
  formatGregorianShort,
  formatHijriMonthSpan,
  fromLocalDateKey,
  getHijriDayOffset,
  isSameLocalDay,
  toLocalDateKey,
} from '@/lib/calendar';

describe('calendar grid', () => {
  it('builds a six-week grid starting on Sunday', () => {
    const grid = generateCalendarGrid(2026, 10, {}); // November 2026
    expect(grid).toHaveLength(42);
    expect(grid[0].date.getDay()).toBe(0);
    expect(grid.filter((day) => day.isCurrentMonth)).toHaveLength(30);
  });

  it('flags exactly the Fridays and keeps Sunday dates intact', () => {
    const grid = generateCalendarGrid(2026, 10, {});
    for (const day of grid) {
      expect(day.isFriday).toBe(day.date.getDay() === 5);
    }
    const sundays = grid.filter((day) => day.date.getDay() === 0);
    expect(sundays.length).toBe(6); // 42-cell grid always contains six Sundays
  });

  it('keeps every event that falls on the same Hijri day', () => {
    const probe = new Date(2026, 10, 20);
    const hijri = gregorianToHijri(probe);
    const events: IslamicEvent[] = [
      {
        id: 'a',
        hijriMonth: hijri.month,
        hijriDay: hijri.day,
        name: 'Alpha',
        type: 'holy',
        color: 'bg-amber-500',
        description: 'First event',
      },
      {
        id: 'b',
        hijriMonth: hijri.month,
        hijriDay: hijri.day,
        name: 'Beta',
        type: 'eid',
        color: 'bg-emerald-500',
        description: 'Second event',
      },
    ];

    const grid = generateCalendarGrid(2026, 10, {}, 0, events);
    const day = grid.find((cell) => isSameLocalDay(cell.date, probe));

    expect(day?.events.map((event) => event.name)).toEqual(['Alpha', 'Beta']);
  });

  it('falls back to the built-in events when the feed is empty', () => {
    // 1 Ramadan 1447 falls in February 2026.
    const grid = generateCalendarGrid(2026, 1, {});
    const names = grid.flatMap((day) => day.events.map((event) => event.name));
    expect(names).toContain('Start of Ramadan');
  });

  it('places Arafah and Eid al-Adha on the correct Hijri days', () => {
    expect(ISLAMIC_EVENTS['12-9']?.name).toBe('Day of Arafah');
    expect(ISLAMIC_EVENTS['12-10']?.name).toBe('Eid al-Adha');
    expect(ISLAMIC_EVENTS['12-13']?.name).toBe('Eid al-Adha Day 4');
    expect(ISLAMIC_EVENTS['12-8']).toBeUndefined();
  });
});

describe('calendar helpers', () => {
  it('formats local date keys without a UTC day shift', () => {
    expect(toLocalDateKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(toLocalDateKey(new Date(2026, 10, 20, 23, 59))).toBe('2026-11-20');
    expect(toLocalDateKey(fromLocalDateKey('2026-11-08')!)).toBe('2026-11-08');
    expect(fromLocalDateKey('nope')).toBeNull();
  });

  it('compares local days', () => {
    expect(isSameLocalDay(new Date(2026, 10, 20, 1), new Date(2026, 10, 20, 22))).toBe(true);
    expect(isSameLocalDay(new Date(2026, 10, 20), new Date(2026, 10, 21))).toBe(false);
  });

  it('formats a Hijri month span with the Hijri year', () => {
    const label = formatHijriMonthSpan(2026, 10);
    expect(label).toContain('AH');

    const first = gregorianToHijri(new Date(2026, 10, 1));
    const last = gregorianToHijri(new Date(2026, 11, 0));
    if (first.month !== last.month) {
      expect(label).toContain('–');
    }
    expect(formatHijriMonthSpan(2026, 10, 1)).toContain('AH');
  });

  it('calibrates the local Hijri day to the upstream report', () => {
    const date = new Date(2026, 10, 8);
    const local = gregorianToHijri(date);

    expect(getHijriDayOffset(null, date)).toBe(0);
    expect(getHijriDayOffset({ day: 'nope' }, date)).toBe(0);
    expect(getHijriDayOffset({ day: String(local.day) }, date)).toBe(0);

    // A report of the 1st while the local algorithm says a late-month day means
    // the upstream calendar rolled over first — normalize forward, not back.
    expect(getHijriDayOffset({ day: '1' }, date)).toBe((1 - local.day + 30) % 30);
  });

  it('handles a Hijri month boundary without the ±30 wrap', () => {
    const boundary = new Date(2025, 1, 28); // locally 29 Sha'ban 1446
    const local = gregorianToHijri(boundary);
    expect(local.month).toBe(8);
    expect(local.day).toBe(29);

    // The upstream calendar starts Ramadan one day earlier.
    expect(getHijriDayOffset({ day: '1', month: '9', year: '1446' }, boundary)).toBe(1);
    // Even when only the day is supplied, a 29-day month must not be wrapped
    // through a hard-coded 30-day month.
    expect(getHijriDayOffset({ day: '1' }, boundary)).toBe(1);
    expect(getHijriDayOffset({ day: '29' }, new Date(2025, 2, 1))).toBe(-1);
  });

  it('uses translated month names when the browser lacks locale data', () => {
    const date = new Date(2026, 10, 8);
    const months = ['M01', 'M02', 'M03', 'M04', 'M05', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M12'];
    const weekdays = ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6'];

    expect(formatGregorianMonth(date, 'xx', months)).toBe('M11 2026');
    expect(formatGregorianFull(date, 'xx', months, weekdays)).toBe('D0, 8 M11 2026');
    expect(formatGregorianShort(date, 'xx', months)).toBe('8 M11');
  });
});
