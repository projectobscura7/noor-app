// Hijri (Islamic) Calendar Conversion + Islamic Events
// Uses the Kuwaiti Algorithm for Gregorian ↔ Hijri conversion
// Accurate to ±1 day for dates between 1937-2076 CE

const HIJRI_MONTHS_EN = [
  'Muharram', 'Safar', 'Rabi al-Awwal', 'Rabi al-Thani',
  'Jumada al-Ula', 'Jumada al-Thani', 'Rajab', "Sha'ban",
  'Ramadan', 'Shawwal', "Dhul Qi'dah", 'Dhul Hijjah'
];

const HIJRI_MONTHS_AR = [
  'المحرّم', 'صفر', 'ربيع الأوّل', 'ربيع الثاني',
  'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان',
  'رمضان', 'شوّال', 'ذو القعدة', 'ذو الحجّة'
];

const HIJRI_MONTH_DAYS = [30, 29, 30, 29, 30, 29, 30, 29, 30, 29, 30, 29];

export interface HijriDate {
  day: number;
  month: number;
  monthName: string;
  monthNameAr: string;
  year: number;
  formatted: string;
}

/**
 * Convert a Gregorian date to Hijri using the Kuwaiti Algorithm.
 * This is the standard algorithm used by most Islamic apps and libraries.
 * Reference: https://www.ummulqura.org.sa/
 */
export function gregorianToHijri(date: Date): HijriDate {
  const d = date.getDate();
  const m = date.getMonth() + 1;
  const y = date.getFullYear();

  // Step 1: Compute Julian Day Number (JDN) for Gregorian calendar
  const a = Math.floor((14 - m) / 12);
  const yy = y + 4800 - a;
  const mm = m + 12 * a - 3;
  const jdn = d + Math.floor((153 * mm + 2) / 5) + 365 * yy
    + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;

  // Step 2: Convert JDN to Hijri (Kuwaiti Algorithm)
  const l = jdn - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  const l2 = l - 10631 * n + 354;
  const j = Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719)
    + Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
  const l3 = l2 - Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50)
    - Math.floor(j / 16) * Math.floor((15238 * j) / 43) + 29;
  const hMonth = Math.floor((24 * l3) / 709);
  const hDay = l3 - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;

  const correctedMonth = Math.max(1, Math.min(12, hMonth));
  const correctedDay = Math.max(1, hDay);

  return {
    day: correctedDay,
    month: correctedMonth,
    monthName: HIJRI_MONTHS_EN[correctedMonth - 1] || 'Unknown',
    monthNameAr: HIJRI_MONTHS_AR[correctedMonth - 1] || '',
    year: hYear,
    formatted: `${correctedDay} ${HIJRI_MONTHS_EN[correctedMonth - 1]} ${hYear} AH`
  };
}

/**
 * Convert Hijri date back to Gregorian (inverse Kuwaiti algorithm).
 */
export function hijriToGregorian(hDay: number, hMonth: number, hYear: number): Date {
  const n = hYear - 1;
  const c = Math.floor(n / 30);
  const r = n % 30;
  const s = Math.floor((c * 10631) / 30) + 354;
  const totalDays = s + Math.floor((r * 354) / 30) + 29;

  // Approximate JDN from Hijri
  const jdn = totalDays + 1948440 - 10632;

  // Convert JDN to Gregorian
  const a2 = jdn + 32044;
  const b = Math.floor((4 * a2 + 3) / 146097);
  const c2 = a2 - Math.floor(b * 146097 / 4);
  const d = Math.floor((4 * c2 + 3) / 1461);
  const e = c2 - Math.floor(1461 * d / 4);
  const m = Math.floor((5 * e + 2) / 153);

  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);

  return new Date(year, month - 1, day);
}

export function getDayOfWeek(date: Date): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return days[date.getDay()];
}

export function getArabicDay(date: Date): string {
  const days = ['Al-Ahad', 'Al-Ithnayn', 'Ath-Thulatha', 'Al-Arba\'a', 'Al-Khamis', 'Al-Jumu\'ah', 'As-Sabt'];
  return days[date.getDay()];
}

export function isFriday(date: Date): boolean {
  return date.getDay() === 5;
}

// Calendar helpers
export function getHijriMonthLength(month: number, year: number): number {
  const cycle = year % 30;
  const leapYears = [2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29];
  const isLeap = leapYears.includes(cycle);

  if (month === 12 && isLeap) return 30;
  return HIJRI_MONTH_DAYS[month - 1];
}

export interface CalendarDay {
  date: Date;
  dayOfMonth: number;
  hijriDay: number;
  hijriMonth: number;
  hijriYear: number;
  hijriMonthName: string;
  isCurrentMonth: boolean;
  isToday: boolean;
  isFriday: boolean;
  events: IslamicEvent[];
}

export interface IslamicEvent {
  id?: string;
  hijriMonth?: number;
  hijriDay?: number;
  name: string;
  nameAr?: string | null;
  type: 'eid' | 'holy' | 'notable' | 'fasting';
  color: string;
  description: string;
}

// Islamic events database - based on Hijri month/day
export const ISLAMIC_EVENTS: Record<string, Omit<IslamicEvent, 'color'>> = {
  '1-1': { name: 'Islamic New Year', type: 'holy', description: '1st Muharram - Beginning of the Hijri calendar year' },
  '1-10': { name: 'Day of Ashura', type: 'holy', description: '10th Muharram - Commemorates the martyrdom of Husayn ibn Ali' },
  '1-9': { name: "Day of Tasu'a", type: 'notable', description: "9th Muharram - Eve of Ashura" },
  '3-12': { name: 'Mawlid al-Nabi', type: 'notable', description: '12th Rabi al-Awwal - Birthday of Prophet Muhammad (PBUH)' },
  '7-27': { name: "Isra and Mi'raj", type: 'holy', description: "27th Rajab - Night Journey and Ascension" },
  '7-1': { name: 'Start of Rajab', type: 'notable', description: '1st Rajab - One of the sacred months' },
  '8-1': { name: "Start of Sha'ban", type: 'notable', description: "1st Sha'ban - Month of preparation for Ramadan" },
  '8-15': { name: 'Shab-e-Barat', type: 'holy', description: '15th Sha\'ban - Night of Forgiveness' },
  '9-1': { name: 'Start of Ramadan', type: 'holy', description: '1st Ramadan - Beginning of the holy month of fasting' },
  '9-27': { name: 'Laylat al-Qadr', type: 'holy', description: '27th Ramadan (approx) - Night of Power' },
  '10-1': { name: 'Eid al-Fitr', type: 'eid', description: '1st Shawwal - Festival of Breaking the Fast' },
  '10-2': { name: 'Eid al-Fitr Day 2', type: 'eid', description: '2nd Shawwal - Continued celebration' },
  '10-3': { name: 'Eid al-Fitr Day 3', type: 'eid', description: '3rd Shawwal - Final day of Eid' },
  '12-9': { name: 'Day of Arafah', type: 'holy', description: '9th Dhul Hijjah - Day of standing at Arafat' },
  '12-10': { name: 'Eid al-Adha', type: 'eid', description: '10th Dhul Hijjah - Festival of Sacrifice' },
  '12-11': { name: 'Eid al-Adha Day 2', type: 'eid', description: '11th Dhul Hijjah - Days of Tashreeq' },
  '12-12': { name: 'Eid al-Adha Day 3', type: 'eid', description: '12th Dhul Hijjah - Days of Tashreeq' },
  '12-13': { name: 'Eid al-Adha Day 4', type: 'eid', description: '13th Dhul Hijjah - Final day of Tashreeq' },
};

export function getEventColor(type: IslamicEvent['type']): string {
  switch (type) {
    case 'eid': return 'bg-emerald-500';
    case 'holy': return 'bg-amber-500';
    case 'notable': return 'bg-sky-500';
    case 'fasting': return 'bg-purple-500/60';
  }
}

// Find Islamic events in a given Gregorian month by scanning each day
export function getIslamicEventsForMonth(hijriMonth: number, hijriYear: number, gregorianMonth: number, gregorianYear: number): Map<number, IslamicEvent[]> {
  const eventsMap = new Map<number, IslamicEvent[]>();
  const daysInMonth = new Date(gregorianYear, gregorianMonth + 1, 0).getDate();

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(gregorianYear, gregorianMonth, d);
    const hijri = gregorianToHijri(date);
    const key = `${hijri.month}-${hijri.day}`;
    const eventDef = ISLAMIC_EVENTS[key];

    if (eventDef) {
      const event: IslamicEvent = { ...eventDef, color: getEventColor(eventDef.type) };
      if (!eventsMap.has(d)) eventsMap.set(d, []);
      eventsMap.get(d)!.push(event);
    }
  }

  return eventsMap;
}

export function getAllIslamicEvents(hijriYear: number): IslamicEvent[] {
  const events: IslamicEvent[] = [];
  for (const [key, eventDef] of Object.entries(ISLAMIC_EVENTS)) {
    events.push({ ...eventDef, color: getEventColor(eventDef.type) });
  }
  return events;
}

/**
 * Hijri date for a Gregorian date, optionally calibrated by a day offset
 * (the upstream prayer API can differ ±1 day from the local algorithm).
 */
export function getHijriForDate(date: Date, hijriDayOffset = 0): HijriDate {
  const h = gregorianToHijri(date);
  if (hijriDayOffset === 0) return h;

  const adjusted = addHijriDays(h.day, h.month, h.year, hijriDayOffset);
  return {
    ...h,
    day: adjusted.day,
    month: adjusted.month,
    year: adjusted.year,
    monthName: HIJRI_MONTHS_EN[adjusted.month - 1] || 'Unknown',
    monthNameAr: HIJRI_MONTHS_AR[adjusted.month - 1] || '',
    formatted: `${adjusted.day} ${HIJRI_MONTHS_EN[adjusted.month - 1]} ${adjusted.year} AH`,
  };
}

// Generate calendar grid data for a month
export function generateCalendarGrid(
  year: number,
  month: number,
  prayerLogs: Record<string, { fajr: boolean; dhuhr: boolean; asr: boolean; maghrib: boolean; isha: boolean }>,
  hijriDayOffset: number = 0,
  events?: IslamicEvent[] // optional dynamic events from DB
): CalendarDay[] {
  const days: CalendarDay[] = [];

  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const startDayOfWeek = firstDay.getDay();
  const daysInMonth = lastDay.getDate();
  const prevMonthLastDay = new Date(year, month, 0).getDate();
  const today = new Date();
  const todayYear = today.getFullYear();
  const todayMonth = today.getMonth();
  const todayDate = today.getDate();

  // Build event lookup map for fast access. A Hijri day can carry more than
  // one event (e.g. a start-of-month note plus a holiday), so keep a list.
  const eventMap = new Map<string, IslamicEvent[]>();
  const addEvent = (key: string, event: IslamicEvent) => {
    const existing = eventMap.get(key);
    if (existing) existing.push(event);
    else eventMap.set(key, [event]);
  };

  if (events && events.length > 0) {
    for (const ev of events) {
      if (ev.hijriMonth == null || ev.hijriDay == null) continue;
      addEvent(`${ev.hijriMonth}-${ev.hijriDay}`, ev);
    }
  } else {
    // Fallback to static events
    for (const [key, def] of Object.entries(ISLAMIC_EVENTS)) {
      const [monthStr, dayStr] = key.split('-');
      addEvent(key, {
        id: `event-${key}`,
        hijriMonth: parseInt(monthStr, 10),
        hijriDay: parseInt(dayStr, 10),
        name: def.name,
        nameAr: def.nameAr ?? null,
        type: def.type,
        color: getEventColor(def.type),
        description: def.description,
      });
    }
  }

  // Helper: get offset-adjusted Hijri info for a date
  const getHijri = (date: Date) => getHijriForDate(date, hijriDayOffset);

  // Pre-fill from previous month
  for (let i = startDayOfWeek - 1; i >= 0; i--) {
    const day = prevMonthLastDay - i;
    const date = new Date(year, month - 1, day);
    const hijri = getHijri(date);
    const key = `${hijri.month}-${hijri.day}`;
    const eventDefs = eventMap.get(key) ?? [];

    days.push({
      date, dayOfMonth: day,
      hijriDay: hijri.day, hijriMonth: hijri.month,
      hijriYear: hijri.year, hijriMonthName: hijri.monthName,
      isCurrentMonth: false,
      isToday: date.getFullYear() === todayYear && date.getMonth() === todayMonth && date.getDate() === todayDate,
      isFriday: date.getDay() === 5,
      events: eventDefs.map((event) => ({ ...event })),
    });
  }

  // Current month days
  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const hijri = getHijri(date);
    const key = `${hijri.month}-${hijri.day}`;
    const eventDefs = eventMap.get(key) ?? [];
    days.push({
      date, dayOfMonth: d,
      hijriDay: hijri.day, hijriMonth: hijri.month,
      hijriYear: hijri.year, hijriMonthName: hijri.monthName,
      isCurrentMonth: true, isToday: date.getFullYear() === todayYear && date.getMonth() === todayMonth && date.getDate() === todayDate,
      isFriday: date.getDay() === 5,
      events: eventDefs.map((event) => ({ ...event })),
    });
  }

  // Next month days to fill the grid (6 rows max = 42 cells)
  const remaining = 42 - days.length;
  for (let d = 1; d <= remaining; d++) {
    const date = new Date(year, month + 1, d);
    const hijri = getHijri(date);
    const key = `${hijri.month}-${hijri.day}`;
    const eventDefs = eventMap.get(key) ?? [];

    days.push({
      date, dayOfMonth: d,
      hijriDay: hijri.day, hijriMonth: hijri.month,
      hijriYear: hijri.year, hijriMonthName: hijri.monthName,
      isCurrentMonth: false,
      isToday: date.getFullYear() === todayYear && date.getMonth() === todayMonth && date.getDate() === todayDate,
      isFriday: date.getDay() === 5,
      events: eventDefs.map((event) => ({ ...event })),
    });
  }

  return days;
}

export { HIJRI_MONTHS_EN, HIJRI_MONTHS_AR, HIJRI_MONTH_DAYS };

/**
 * Adjust a Hijri date by a day offset (positive or negative).
 * Handles month/year rollover using known month lengths.
 */
export function addHijriDays(day: number, month: number, year: number, offset: number): { day: number; month: number; year: number } {
  if (offset === 0) return { day, month, year };

  let d = day + offset;
  let m = month;
  let y = year;

  // Normalize: if d > month length, roll to next month; if d < 1, roll to previous
  while (d > getHijriMonthLength(m, y)) {
    d -= getHijriMonthLength(m, y);
    m++;
    if (m > 12) { m = 1; y++; }
  }
  while (d < 1) {
    m--;
    if (m < 1) { m = 12; y--; }
    d += getHijriMonthLength(m, y);
  }

  return { day: d, month: m, year: y };
}