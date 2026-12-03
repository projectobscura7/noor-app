import { magvar } from 'magvar';

/** WGS84 coordinates of the Kaaba, used for the great-circle bearing. */
export const KAABA_COORDINATES = Object.freeze({
  latitude: 21.4224779,
  longitude: 39.8251832,
});

const EARTH_RADIUS_KM = 6371.0088;

/** Normalise any angle to [0, 360). */
export function normalizeDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/** Shortest signed turn from `from` to `to`, in (-180, 180]. */
export function shortestAngleDelta(from: number, to: number): number {
  const delta = normalizeDegrees(to - from);
  return delta > 180 ? delta - 360 : delta;
}

/**
 * Compass bearing of the device's top edge from the absolute `alpha` angle.
 * Alpha is a counter-clockwise yaw about the vertical axis; headings are
 * clockwise from north.
 */
export function headingFromAlpha(alpha: number): number {
  return normalizeDegrees(360 - alpha);
}

/**
 * Great-circle initial bearing from a point to the Kaaba, clockwise from
 * true north.
 */
export function qiblaBearing(latitude: number, longitude: number): number {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return 0;

  const toRad = Math.PI / 180;
  const lat = latitude * toRad;
  const lon = longitude * toRad;
  const kaabaLat = KAABA_COORDINATES.latitude * toRad;
  const kaabaLon = KAABA_COORDINATES.longitude * toRad;

  const deltaLon = kaabaLon - lon;
  const x = Math.sin(deltaLon);
  const y = Math.cos(lat) * Math.tan(kaabaLat) - Math.sin(lat) * Math.cos(deltaLon);

  return normalizeDegrees((Math.atan2(x, y) * 180) / Math.PI);
}

/** Great-circle distance to the Kaaba in kilometres. */
export function distanceToKaabaKm(latitude: number, longitude: number): number {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return 0;

  const toRad = Math.PI / 180;
  const dLat = (KAABA_COORDINATES.latitude - latitude) * toRad;
  const dLon = (KAABA_COORDINATES.longitude - longitude) * toRad;
  const lat1 = latitude * toRad;
  const lat2 = KAABA_COORDINATES.latitude * toRad;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return EARTH_RADIUS_KM * c;
}

/**
 * Magnetic declination (variation) for a location, in degrees. Positive means
 * magnetic north lies east of true north. Uses the WMM2025–2030 model.
 */
export function magneticDeclination(
  latitude: number,
  longitude: number,
  date: Date = new Date()
): number {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return 0;

  try {
    const value = magvar(latitude, longitude, 0, date);
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

/** Convert a magnetic heading to a true-north heading. */
export function magneticToTrueHeading(
  magneticHeading: number,
  declinationDegrees: number
): number {
  return normalizeDegrees(magneticHeading + declinationDegrees);
}

/**
 * Circular exponential smoothing. Large jumps (a real turn) are followed
 * faster than small jitter, and the result never wraps the long way around.
 */
export function smoothHeading(
  previous: number | null,
  next: number,
  smoothing = 0.2
): number {
  if (previous === null || !Number.isFinite(previous)) return normalizeDegrees(next);

  const delta = shortestAngleDelta(previous, next);
  const factor = Math.abs(delta) > 45 ? 0.55 : smoothing;
  return normalizeDegrees(previous + delta * factor);
}
