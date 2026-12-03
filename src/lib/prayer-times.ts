// Prayer Times Calculation - Extended with multiple calculation methods
// Based on spherical trigonometry for sun position

/** Canonical display and calculation order — consumed by the home screen. */
export const PRAYER_KEYS = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerKey = (typeof PRAYER_KEYS)[number];

export interface PrayerTimes {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerTime24 {
  fajr24: number;
  sunrise24: number;
  dhuhr24: number;
  asr24: number;
  maghrib24: number;
  isha24: number;
}

export type AsrMethod = "Shafi'i" | "Hanafi";

export interface PrayerCalcMethod {
  id: string;
  name: string;
  shortName: string;
  fajrAngle: number;
  ishaAngle: number | null;
  ishaMinutes?: number;
  description: string;
}

// ─── Standard Calculation Methods ───────────────────────────────────
export const PRAYER_METHODS: PrayerCalcMethod[] = [
  {
    id: 'mwl',
    name: 'Muslim World League (MWL)',
    shortName: 'MWL',
    fajrAngle: 18,
    ishaAngle: 17,
    description: 'Used worldwide. Fajr 18°, Isha 17°. Standard for most regions.',
  },
  {
    id: 'isna',
    name: 'Islamic Society of North America (ISNA)',
    shortName: 'ISNA',
    fajrAngle: 15,
    ishaAngle: 15,
    description: 'Used in North America. Fajr 15°, Isha 15°.',
  },
  {
    id: 'egyptian',
    name: 'Egyptian General Authority of Survey',
    shortName: 'Egyptian',
    fajrAngle: 19.5,
    ishaAngle: 17.5,
    description: 'Used in Africa and parts of Asia. Fajr 19.5°, Isha 17.5°.',
  },
  {
    id: 'umm_al_qura',
    name: 'Umm Al-Qura University, Makkah',
    shortName: 'Umm Al-Qura',
    fajrAngle: 18.5,
    ishaAngle: null,
    ishaMinutes: 90,
    description: 'Used in Saudi Arabia. Fajr 18.5°, Isha 90 min after Maghrib.',
  },
  {
    id: 'karachi',
    name: 'University of Islamic Sciences, Karachi',
    shortName: 'Karachi',
    fajrAngle: 18,
    ishaAngle: 18,
    description: 'Used in Pakistan, Bangladesh, India. Fajr 18°, Isha 18°.',
  },
  {
    id: 'algerian',
    name: 'Algerian Minister of Religious Affairs and Wakfs',
    shortName: 'Algerian',
    fajrAngle: 18,
    ishaAngle: 17,
    description: 'Used in Algeria and parts of North Africa. Fajr 18°, Isha 17°.',
  },
  {
    id: 'turkish',
    name: 'Turkish Directorate of Religious Affairs (Diyanet)',
    shortName: 'Diyanet',
    fajrAngle: 18,
    ishaAngle: 17,
    description: 'Used in Turkey. Fajr 18°, Isha 17° with special angle interpolation.',
  },
  {
    id: 'tehran',
    name: 'Institute of Geophysics, University of Tehran',
    shortName: 'Tehran',
    fajrAngle: 17.7,
    ishaAngle: 14,
    description: 'Used in Iran. Fajr 17.7°, Isha 14°. Based on solar elevation.',
  },
  {
    id: 'moroccan',
    name: 'Moroccan Ministry of Islamic Affairs',
    shortName: 'Moroccan',
    fajrAngle: 19,
    ishaAngle: 17,
    description: 'Used in Morocco. Fajr 19°, Isha 17°.',
  },
  {
    id: 'jakim',
    name: 'Department of Islamic Advancement, Malaysia (JAKIM)',
    shortName: 'JAKIM',
    fajrAngle: 20,
    ishaAngle: 18,
    description: 'Used in Malaysia, Singapore, Indonesia. Fajr 20°, Isha 18°.',
  },
  {
    id: 'uiof',
    name: 'UOIF (France)',
    shortName: 'UOIF',
    fajrAngle: 12,
    ishaAngle: 12,
    description: 'Used by French Muslims. Fajr 12°, Isha 12°.',
  },
  {
    id: 'muis',
    name: 'Majlis Ugama Islam Singapura (MUIS)',
    shortName: 'MUIS',
    fajrAngle: 20,
    ishaAngle: 18,
    description: 'Used in Singapore. Fajr 20°, Isha 18°.',
  },
];

// ─── Default settings ───────────────────────────────────────────────
export const DEFAULT_METHOD_ID = 'mwl';
export const DEFAULT_ASR_METHOD: AsrMethod = "Shafi'i";

// ─── Utility Functions ──────────────────────────────────────────────

interface SunPosition {
  declination: number;
  equation: number;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

// Wraps an angle (in hours) to [0, 24) range — used for clock times
function fixHour24(hour: number): number {
  hour = hour % 24;
  if (hour < 0) hour += 24;
  return hour;
}

// Wraps an angle (in degrees) to [0, 360) — used by the sun position.
// The previous implementation wrapped to [0, 1), which collapsed the solar
// periodic terms and made every day of the year return nearly the same times.
function fixAngle(angle: number): number {
  angle = angle % 360;
  if (angle < 0) angle += 360;
  return angle;
}

function sunPosition(jd: number): SunPosition {
  const D = jd - 2451545.0;
  const g = fixAngle(357.529 + 0.98560028 * D);
  const q = fixAngle(280.459 + 0.98564736 * D);
  const L = fixAngle(q + 1.915 * Math.sin(toRadians(g)) + 0.02 * Math.sin(toRadians(2 * g)));
  const e = 23.439 - 0.00000036 * D;
  const RA = fixHour24(
    toDegrees(Math.atan2(Math.cos(toRadians(e)) * Math.sin(toRadians(L)), Math.cos(toRadians(L)))) / 15
  );
  const declination = toDegrees(Math.asin(Math.sin(toRadians(e)) * Math.sin(toRadians(L))));
  const equation = q / 15 - RA;
  return { declination, equation };
}

function julianDate(year: number, month: number, day: number): number {
  if (month <= 2) {
    year -= 1;
    month += 12;
  }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

// Solar noon in local clock hours (0–24)
function midDay(equation: number, lon: number, timezone: number): number {
  return fixHour24(12 - equation - lon / 15 + timezone);
}

// Hour angle for a given sun altitude, returns offset in hours from noon
function sunAngleOffset(angle: number, lat: number, declination: number): number {
  const a = toRadians(angle);
  const b = toRadians(lat);
  const c = toRadians(declination);
  const cosVal = (Math.sin(a) - Math.sin(b) * Math.sin(c)) / (Math.cos(b) * Math.cos(c));
  const clamped = Math.max(-1, Math.min(1, cosVal));
  const D = toDegrees(Math.acos(clamped)) / 15;
  return D;
}

// Compute a prayer time in clock hours given the sun altitude angle
function sunAngleTime(angle: number, noon: number, lat: number, declination: number, beforeNoon: boolean): number {
  const offset = sunAngleOffset(angle, lat, declination);
  return fixHour24(beforeNoon ? noon - offset : noon + offset);
}

function asrTime(factor: number, noon: number, lat: number, declination: number): number {
  const a = toRadians(lat);
  const d = toRadians(declination);
  // Asr altitude: cot(alt) = shadowFactor + tan|lat - decl|. The altitude must
  // then go through the hour-angle formula above — dividing the altitude by 15
  // directly (the previous implementation) produced times ~2h early and made
  // the Hanafi school earlier than Shafi'i.
  const altitude = toDegrees(Math.atan(1 / (factor + Math.tan(Math.abs(a - d)))));
  return sunAngleTime(altitude, noon, lat, declination, false);
}

function formatTime(hours: number): string {
  hours = fixHour24(hours);
  const h = Math.floor(hours);
  const m = Math.floor((hours - h) * 60);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
}

/**
 * Reformat an upstream `h:mm AM/PM` value for the 12/24-hour preference.
 * Returns the input untouched when it is already 12-hour or malformed.
 */
export function formatPrayerTime(time: string, use24h: boolean): string {
  if (!use24h || !time) return time;
  const [clock, period] = time.split(' ');
  const [rawHour, minute] = clock.split(':').map(Number);
  if (!Number.isFinite(rawHour) || !Number.isFinite(minute)) return time;
  let hours = rawHour;
  if (period === 'PM' && hours < 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;
  return `${String(hours).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * Minutes since midnight for a prayer time in either 24-hour ("13:05") or
 * 12-hour ("1:05 PM", "1:05 م") form.
 *
 * 12 PM must stay 12: adding 12 to every PM hour made the next-prayer
 * countdown treat Dhuhr (12:51 PM) as 24:51, so after noon the home screen
 * counted down to the wrong prayer.
 */
export function prayerTimeToMinutes(timeStr: string | undefined): number {
  if (!timeStr) return 0;
  const [clock, period = ''] = timeStr.split(' ');
  const [h, m] = clock.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  let hours = h;
  if (period === 'PM' || period === 'م') {
    if (h !== 12) hours = h + 12;
  } else if ((period === 'AM' || period === 'ص') && h === 12) {
    hours = 0;
  }
  return hours * 60 + m;
}

// ─── Core Calculation ───────────────────────────────────────────────

export interface PrayerCalcOptions {
  date?: Date;
  latitude?: number;
  longitude?: number;
  timezone?: number;
  methodId?: string;
  asrMethod?: AsrMethod;
}

function resolveMethod(methodId?: string): PrayerCalcMethod {
  if (methodId) {
    const found = PRAYER_METHODS.find(m => m.id === methodId);
    if (found) return found;
  }
  return PRAYER_METHODS.find(m => m.id === DEFAULT_METHOD_ID)!;
}

function calculateRaw(
  date: Date,
  lat: number,
  lon: number,
  tz: number,
  method: PrayerCalcMethod,
  asrMethod: AsrMethod
) {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  const jd = julianDate(year, month, day);
  const { declination, equation } = sunPosition(jd);

  const noon = midDay(equation, lon, tz);

  const fajr = sunAngleTime(-method.fajrAngle, noon, lat, declination, true);
  const sunrise = sunAngleTime(-0.833, noon, lat, declination, true);
  const asrFactor = asrMethod === 'Hanafi' ? 2 : 1;
  const asr = asrTime(asrFactor, noon, lat, declination);
  const maghrib = sunAngleTime(-0.833, noon, lat, declination, false);

  let isha: number;
  if (method.ishaAngle !== null) {
    isha = sunAngleTime(-method.ishaAngle, noon, lat, declination, false);
  } else if (method.ishaMinutes) {
    isha = fixHour24(maghrib + method.ishaMinutes / 60);
  } else {
    isha = sunAngleTime(-17, noon, lat, declination, false);
  }

  return { fajr, sunrise, dhuhr: noon, asr, maghrib, isha };
}

// ─── Public API ─────────────────────────────────────────────────────

export function getPrayerTimes(opts?: PrayerCalcOptions): PrayerTimes {
  const {
    date = new Date(),
    latitude = 41.7,
    longitude = 44.8,
    timezone = 4,
    methodId,
    asrMethod = DEFAULT_ASR_METHOD,
  } = opts || {};

  const method = resolveMethod(methodId);
  const raw = calculateRaw(date, latitude, longitude, timezone, method, asrMethod);

  return {
    fajr: formatTime(raw.fajr),
    sunrise: formatTime(raw.sunrise),
    dhuhr: formatTime(raw.dhuhr),
    asr: formatTime(raw.asr),
    maghrib: formatTime(raw.maghrib),
    isha: formatTime(raw.isha),
  };
}

export function getPrayerTimes24(opts?: PrayerCalcOptions): PrayerTime24 {
  const {
    date = new Date(),
    latitude = 41.7,
    longitude = 44.8,
    timezone = 4,
    methodId,
    asrMethod = DEFAULT_ASR_METHOD,
  } = opts || {};

  const method = resolveMethod(methodId);
  const raw = calculateRaw(date, latitude, longitude, timezone, method, asrMethod);

  return {
    fajr24: Math.floor(raw.fajr * 3600),
    sunrise24: Math.floor(raw.sunrise * 3600),
    dhuhr24: Math.floor(raw.dhuhr * 3600),
    asr24: Math.floor(raw.asr * 3600),
    maghrib24: Math.floor(raw.maghrib * 3600),
    isha24: Math.floor(raw.isha * 3600),
  };
}

export function getNextPrayer(
  times: PrayerTimes,
  opts?: PrayerCalcOptions
): { name: string; time: string; timeUntil: string } {
  const now = new Date();
  // Compare prayer clock times in the selected location's zone, not the
  // device's zone (they differ when viewing another city).
  const zonedOffset = opts?.timezone;
  const currentMinutes =
    typeof zonedOffset === 'number' && Number.isFinite(zonedOffset)
      ? ((now.getUTCHours() * 60 + now.getUTCMinutes() + zonedOffset * 60) % 1440 + 1440) % 1440
      : now.getHours() * 60 + now.getMinutes();

  const prayers = [
    { name: 'Fajr', time: times.fajr },
    { name: 'Sunrise', time: times.sunrise },
    { name: 'Dhuhr', time: times.dhuhr },
    { name: 'Asr', time: times.asr },
    { name: 'Maghrib', time: times.maghrib },
    { name: 'Isha', time: times.isha },
  ];

  for (const prayer of prayers) {
    const [timeStr, ampm] = prayer.time.split(' ');
    const [h, m] = timeStr.split(':').map(Number);
    let hours = h;
    if (ampm === 'PM' && h !== 12) hours += 12;
    if (ampm === 'AM' && h === 12) hours = 0;
    const prayerMinutes = hours * 60 + m;

    if (prayerMinutes > currentMinutes) {
      const diff = prayerMinutes - currentMinutes;
      const hoursUntil = Math.floor(diff / 60);
      const minsUntil = diff % 60;
      const timeUntil = hoursUntil > 0 ? `${hoursUntil}h ${minsUntil}m` : `${minsUntil}m`;
      return { name: prayer.name, time: prayer.time, timeUntil };
    }
  }

  return { name: 'Fajr', time: times.fajr, timeUntil: 'Tomorrow' };
}