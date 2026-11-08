import { addHijriDays, getHijriForDate, gregorianToHijri, HIJRI_MONTHS_EN } from '@/lib/hijri-date';

/** i18n keys for Gregorian month names, January → December. */
export const GREGORIAN_MONTH_KEYS = [
  'jan', 'feb', 'mar', 'apr', 'may', 'jun',
  'jul', 'aug', 'sep', 'oct', 'nov', 'dec',
] as const;

/** Minimal shape of the Hijri date returned by /api/prayer-times. */
export interface UpstreamHijri {
  day: string | number;
  month?: string | number;
  year?: string | number;
}

function toInt(value: string | number | undefined): number | null {
  if (value === undefined) return null;
  const parsed = typeof value === 'number' ? value : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * The upstream (Aladhan) Hijri date can differ ±1 day from the local
 * Kuwaiti algorithm. Return the calibration offset that makes the local
 * date match the API's report.
 *
 * A plain `apiDay - localDay` is wrong across a month boundary (e.g. API
 * says 1 Ramadan, local says 29 Sha'ban → 1, not -28), so when month/year
 * are available we test the few nearby offsets against the actual Hijri
 * calendar and take the one that matches.
 */
export function getHijriDayOffset(apiHijri: UpstreamHijri | null, date: Date = new Date()): number {
  if (!apiHijri) return 0;

  const apiDay = toInt(apiHijri.day);
  if (apiDay === null || apiDay < 1 || apiDay > 30) return 0;

  const apiMonth = toInt(apiHijri.month);
  const apiYear = toInt(apiHijri.year);
  const local = gregorianToHijri(date);

  // Same Hijri month and year — the common case.
  if (apiMonth === local.month && apiYear === local.year) {
    return apiDay - local.day;
  }

  // Month boundary (or only the day was supplied): find the nearby offset
  // that lands on the reported date. The two calendars never drift more
  // than a couple of days around a boundary.
  for (let offset = -3; offset <= 3; offset += 1) {
    const candidate = addHijriDays(local.day, local.month, local.year, offset);
    if (
      candidate.day === apiDay &&
      (apiMonth === null || candidate.month === apiMonth) &&
      (apiYear === null || candidate.year === apiYear)
    ) {
      return offset;
    }
  }

  // Fallback for partial upstream data: normalize into ±15.
  let diff = apiDay - local.day;
  if (diff > 15) diff -= 30;
  else if (diff < -15) diff += 30;
  return diff;
}

/** Local calendar key (never uses toISOString, which can shift the day). */
export function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parse a `YYYY-MM-DD` key as a local date (the inverse of toLocalDateKey). */
export function fromLocalDateKey(key: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const EN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function tryIntl(date: Date, locale: string, options: Intl.DateTimeFormatOptions): string | null {
  const formatter = getFormatter(locale, options);
  if (!formatter) return null;
  try {
    return formatter.format(date);
  } catch {
    return null;
  }
}

// Locale data does not change within a Gregorian month, and the grid renders
// ~42 date labels per pass — cache both the formatters and the detection.
const formatterCache = new Map<string, Intl.DateTimeFormat>();
const monthLocaleCache = new Map<string, boolean>();

function getFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat | null {
  const key = `${locale}|${options.weekday ?? ''}|${options.day ?? ''}|${options.month ?? ''}|${options.year ?? ''}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;
  try {
    const formatter = new Intl.DateTimeFormat(locale, options);
    formatterCache.set(key, formatter);
    return formatter;
  } catch {
    return null;
  }
}

/**
 * Some browsers ship incomplete locale data (Chrome renders Azerbaijani
 * months as "M11" and has no Georgian data at all, silently falling back to
 * English). Detect that so the calendar can use the translated month names.
 */
function hasLocalizedMonths(locale: string, date: Date): boolean {
  if (locale.startsWith('en')) return true;

  const cacheKey = `${locale}|${date.getFullYear()}-${date.getMonth()}`;
  const cached = monthLocaleCache.get(cacheKey);
  if (cached !== undefined) return cached;

  const localized = tryIntl(date, locale, { month: 'long' });
  let localizedOk = false;
  if (localized) {
    const english = tryIntl(date, 'en-US', { month: 'long' });
    const isEnglishFallback =
      !!english && localized.trim().toLowerCase() === english.trim().toLowerCase();
    // Reject placeholder output such as "M11" (one letter + digits).
    localizedOk = !isEnglishFallback && localized.replace(/[^\p{L}]/gu, '').length >= 3;
  }

  monthLocaleCache.set(cacheKey, localizedOk);
  return localizedOk;
}

export function formatGregorianMonth(
  date: Date,
  locale: string,
  fallbackMonths?: readonly string[]
): string {
  if (hasLocalizedMonths(locale, date)) {
    const formatted = tryIntl(date, locale, { month: 'long', year: 'numeric' });
    if (formatted) return formatted;
  }
  const month = fallbackMonths?.[date.getMonth()] ?? EN_MONTHS[date.getMonth()];
  return `${month} ${date.getFullYear()}`;
}

export function formatGregorianFull(
  date: Date,
  locale: string,
  fallbackMonths?: readonly string[],
  fallbackWeekdays?: readonly string[]
): string {
  if (hasLocalizedMonths(locale, date)) {
    const formatted = tryIntl(date, locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    if (formatted) return formatted;
  }
  const month = fallbackMonths?.[date.getMonth()] ?? EN_MONTHS[date.getMonth()];
  const weekday = fallbackWeekdays?.[date.getDay()];
  const datePart = `${date.getDate()} ${month} ${date.getFullYear()}`;
  return weekday ? `${weekday}, ${datePart}` : datePart;
}

export function formatGregorianShort(
  date: Date,
  locale: string,
  fallbackMonths?: readonly string[]
): string {
  if (hasLocalizedMonths(locale, date)) {
    const formatted = tryIntl(date, locale, { day: 'numeric', month: 'short' });
    if (formatted) return formatted;
  }
  const month = fallbackMonths?.[date.getMonth()] ?? EN_MONTHS[date.getMonth()];
  return `${date.getDate()} ${month}`;
}

/** e.g. "Jumada al-Ula 1447 AH" or "Ramadan – Shawwal 1447 AH". */
export function formatHijriMonthSpan(year: number, month: number, hijriDayOffset = 0): string {
  const first = getHijriForDate(new Date(year, month, 1), hijriDayOffset);
  const last = getHijriForDate(new Date(year, month + 1, 0), hijriDayOffset);
  const firstLabel = `${HIJRI_MONTHS_EN[first.month - 1]} ${first.year} AH`;
  const lastLabel = `${HIJRI_MONTHS_EN[last.month - 1]} ${last.year} AH`;

  if (firstLabel === lastLabel) return firstLabel;
  if (first.year === last.year) {
    return `${HIJRI_MONTHS_EN[first.month - 1]} – ${lastLabel}`;
  }
  return `${firstLabel} – ${lastLabel}`;
}
