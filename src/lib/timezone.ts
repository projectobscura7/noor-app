/**
 * Timezone helpers for prayer calculations.
 *
 * A numeric offset guessed from longitude is wrong for real zones (Baku is
 * UTC+4, not UTC+3.5; Tbilisi is UTC+4 during DST, not UTC+3). Resolve an IANA
 * zone instead, then derive the offset for the specific date so DST is honored.
 */

/** Returns a valid IANA zone or null. */
export function normalizeTimeZone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const zone = value.trim();
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

/** Device/browser timezone (usually correct for GPS-detected locations). */
export function deviceTimeZone(): string | null {
  try {
    return normalizeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return null;
  }
}

/**
 * UTC offset in hours for `timeZone` at `date` (DST-aware). `Asia/Kolkata`
 * returns 5.5, `America/New_York` returns -5 in January and -4 in July.
 */
export function getTimeZoneOffsetHours(
  timeZone: string | null | undefined,
  date: Date = new Date()
): number | null {
  const zone = normalizeTimeZone(timeZone);
  if (!zone) return null;
  try {
    const name = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      timeZoneName: 'longOffset',
    })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')?.value;
    if (!name) return null;
    if (name === 'GMT' || name === 'UTC') return 0;
    const match = name.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?/);
    if (!match) return null;
    const hours = Number(match[2]);
    const minutes = match[3] ? Number(match[3]) : 0;
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
    return (match[1] === '-' ? -1 : 1) * (hours + minutes / 60);
  } catch {
    return null;
  }
}

/**
 * Clock time in a target zone as minutes since midnight plus seconds.
 * Returns null when the zone is invalid/unknown so callers can fall back to
 * the device clock.
 */
export function zonedClock(
  date: Date,
  timeZone: string | null | undefined
): { minutes: number; seconds: number } | null {
  const offset = getTimeZoneOffsetHours(timeZone, date);
  if (offset === null) return null;
  const shifted = new Date(date.getTime() + offset * 3_600_000);
  return {
    minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds(),
  };
}

/**
 * Look up the IANA zone for coordinates. Loaded lazily: the lookup table is
 * only needed when the user picks a city manually, not for first paint.
 */
export async function lookupTimeZone(
  latitude: number,
  longitude: number
): Promise<string | null> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  try {
    const module = await import('tz-lookup');
    const lookup = module.default as unknown;
    if (typeof lookup !== 'function') return null;
    return normalizeTimeZone(lookup(latitude, longitude));
  } catch {
    return null;
  }
}

/** Local calendar date key (`YYYY-MM-DD`). */
export function localDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Calendar date key in the target zone. Prayer times belong to the date at
 * the *location*, not the viewer's device date.
 */
export function todayKeyInZone(timeZone?: string | null, date: Date = new Date()): string {
  const zone = normalizeTimeZone(timeZone);
  if (!zone) return localDateKey(date);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    if (/^\d{4}$/.test(year) && /^\d{2}$/.test(month) && /^\d{2}$/.test(day)) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    /* fall through */
  }
  return localDateKey(date);
}

/** Parse a `YYYY-MM-DD` key into a local Date (null when invalid). */
export function dateFromKey(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Delay until the next midnight in `timeZone`, plus a 5s safety margin.
 * Falls back to the device's next midnight when the zone is unknown.
 */
export function millisecondsUntilNextMidnight(
  timeZone?: string | null,
  now: Date = new Date()
): number {
  const zone = normalizeTimeZone(timeZone);
  if (zone) {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).formatToParts(now);
      const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
      const hour = get('hour') % 24;
      const minute = get('minute');
      const second = get('second');
      if ([hour, minute, second].every(Number.isFinite)) {
        const elapsed = hour * 3600 + minute * 60 + second;
        return Math.max(1000, (86_400 - elapsed) * 1000 + 5000);
      }
    } catch {
      /* fall through */
    }
  }
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
  return Math.max(1000, next.getTime() - now.getTime());
}
