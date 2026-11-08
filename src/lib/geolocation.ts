/**
 * Shared client-side geolocation helper.
 *
 * Wraps `navigator.geolocation` with typed failures so the UI can explain
 * exactly why detection failed (permission, insecure origin, no provider,
 * timeout) and always offer the manual city picker. Some embedded webviews
 * never invoke either geolocation callback, so an independent safety timer
 * guarantees the caller never stays in a loading state forever.
 */

export type GeolocationErrorCode =
  | 'unsupported'
  | 'insecure-origin'
  | 'denied'
  | 'unavailable'
  | 'timeout'
  | 'unknown';

/** i18n keys under the app's `location.error` namespace. */
export const LOCATION_ERROR_KEYS: Record<GeolocationErrorCode, string> = {
  unsupported: 'location.error.unsupported',
  'insecure-origin': 'location.error.insecureOrigin',
  denied: 'location.error.denied',
  unavailable: 'location.error.unavailable',
  timeout: 'location.error.timeout',
  unknown: 'location.error.unknown',
};

export class GeolocationFailure extends Error {
  readonly code: GeolocationErrorCode;

  constructor(code: GeolocationErrorCode) {
    super(code);
    this.name = 'GeolocationFailure';
    this.code = code;
  }
}

/** Map a DOM PositionError (or our own failure) to a typed code. */
export function getGeolocationErrorCode(error: unknown): GeolocationErrorCode {
  if (error instanceof GeolocationFailure) return error.code;
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (code === 1) return 'denied';
    if (code === 2) return 'unavailable';
    if (code === 3) return 'timeout';
  }
  return 'unknown';
}

const DEFAULT_TIMEOUT_MS = 8000;
/** Extra time after the browser timeout before we give up ourselves. */
const SAFETY_MARGIN_MS = 1500;

/**
 * Promise wrapper around `navigator.geolocation.getCurrentPosition`.
 * Rejects with `GeolocationFailure` carrying a typed code.
 */
export function getCurrentPosition(
  options?: PositionOptions
): Promise<GeolocationPosition> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return Promise.reject(new GeolocationFailure('unsupported'));
  }
  // Geolocation is only exposed on secure origins (HTTPS or localhost).
  if (window.isSecureContext === false) {
    return Promise.reject(new GeolocationFailure('insecure-origin'));
  }
  if (!('geolocation' in navigator) || !navigator.geolocation) {
    return Promise.reject(new GeolocationFailure('unsupported'));
  }

  const timeout = options?.timeout ?? DEFAULT_TIMEOUT_MS;

  return new Promise((resolve, reject) => {
    let settled = false;

    const safety = setTimeout(() => {
      finish(() => reject(new GeolocationFailure('timeout')));
    }, timeout + SAFETY_MARGIN_MS);

    function finish(action: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      action();
    }

    try {
      navigator.geolocation.getCurrentPosition(
        (position) => finish(() => resolve(position)),
        (error) => finish(() => reject(new GeolocationFailure(getGeolocationErrorCode(error)))),
        { enableHighAccuracy: false, maximumAge: 300000, ...options, timeout }
      );
    } catch {
      finish(() => reject(new GeolocationFailure('unknown')));
    }
  });
}
