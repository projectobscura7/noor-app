'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { PRAYER_METHODS, DEFAULT_METHOD_ID, DEFAULT_ASR_METHOD, type AsrMethod, type PrayerCalcMethod } from '@/lib/prayer-times';
import { reverseGeocodeCached } from '@/lib/geocode';
import {
  getCurrentPosition,
  getGeolocationErrorCode,
  type GeolocationErrorCode,
} from '@/lib/geolocation';
import {
  deviceTimeZone,
  getTimeZoneOffsetHours,
  lookupTimeZone,
  normalizeTimeZone,
} from '@/lib/timezone';

// ─── Settings Shape ─────────────────────────────────────────────────
// NOTE: Quran display/reading settings live in useQuranStore.settings (Zustand).
// This context handles ONLY prayer, location, and appearance settings.
// It is the single source of truth for the live Noor home/Qibla.

export interface AppSettings {
  // Prayer
  methodId: string;
  asrMethod: AsrMethod;
  latitude: number;
  longitude: number;
  /** Current UTC offset in hours for `timezoneName` (or the legacy estimate). */
  timezone: number;
  /** IANA zone of the selected location, when known. */
  timezoneName: string | null;
  locationName: string;
  locationDetected: boolean;
  // Appearance
  showHijriDate: boolean;
  timeFormat24h: boolean;
}

const STORAGE_KEY = 'noor-app-settings';

/** `parseFloat(...) || fallback` treated a valid 0 as missing; don't. */
function envNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const DEFAULT_TIMEZONE_NAME = normalizeTimeZone(
  process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE_NAME
);

const DEFAULT_SETTINGS: AppSettings = {
  methodId: process.env.NEXT_PUBLIC_DEFAULT_PRAYER_METHOD || DEFAULT_METHOD_ID,
  asrMethod: (process.env.NEXT_PUBLIC_DEFAULT_ASR_METHOD as AsrMethod | undefined) || DEFAULT_ASR_METHOD,
  latitude: envNumber(process.env.NEXT_PUBLIC_DEFAULT_LATITUDE, 41.7),
  longitude: envNumber(process.env.NEXT_PUBLIC_DEFAULT_LONGITUDE, 44.8),
  timezone:
    getTimeZoneOffsetHours(DEFAULT_TIMEZONE_NAME) ??
    envNumber(process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE, 4),
  timezoneName: DEFAULT_TIMEZONE_NAME,
  locationName: process.env.NEXT_PUBLIC_DEFAULT_LOCATION_NAME || 'Tbilisi, Georgia',
  locationDetected: false,
  showHijriDate: true,
  timeFormat24h: false,
};

function coordinateName(lat: number, lon: number): string {
  return `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Validate persisted settings; unknown/stale keys are ignored. */
function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') as Record<string, unknown>;
    const lat =
      isFiniteNumber(stored.latitude) && stored.latitude >= -90 && stored.latitude <= 90
        ? stored.latitude
        : DEFAULT_SETTINGS.latitude;
    const lon =
      isFiniteNumber(stored.longitude) && stored.longitude >= -180 && stored.longitude <= 180
        ? stored.longitude
        : DEFAULT_SETTINGS.longitude;
    const tzRaw =
      isFiniteNumber(stored.timezone) && stored.timezone >= -12 && stored.timezone <= 14
        ? stored.timezone
        : DEFAULT_SETTINGS.timezone;
    const timezoneName = normalizeTimeZone(stored.timezoneName);
    // A stored IANA zone is authoritative (and DST-aware); the numeric value
    // is only a cache that older builds guessed from longitude.
    const tzFromName = getTimeZoneOffsetHours(timezoneName);
    // Older builds stored `-longitude / 15` (wrong sign), producing offsets
    // like UTC-3.5 for Baku. Recompute when the sign contradicts longitude.
    const tz =
      tzFromName ??
      ((lon >= 0 && tzRaw < 0) || (lon < 0 && tzRaw > 0)
        ? Math.round((lon / 15) * 2) / 2
        : tzRaw);
    const methodId =
      typeof stored.methodId === 'string' && PRAYER_METHODS.some((m) => m.id === stored.methodId)
        ? stored.methodId
        : DEFAULT_SETTINGS.methodId;
    const asrMethod: AsrMethod =
      stored.asrMethod === 'Hanafi' || stored.asrMethod === "Shafi'i"
        ? stored.asrMethod
        : DEFAULT_SETTINGS.asrMethod;
    const locationName =
      typeof stored.locationName === 'string' && stored.locationName.trim()
        ? stored.locationName
        : stored.locationDetected === true
          ? coordinateName(lat, lon)
          : DEFAULT_SETTINGS.locationName;

    const hasValidCoordinates =
      isFiniteNumber(stored.latitude) &&
      stored.latitude >= -90 &&
      stored.latitude <= 90 &&
      isFiniteNumber(stored.longitude) &&
      stored.longitude >= -180 &&
      stored.longitude <= 180;

    return {
      methodId,
      asrMethod,
      latitude: lat,
      longitude: lon,
      timezone: tz,
      timezoneName,
      locationName,
      // Never claim a detected location if its coordinates were invalid.
      locationDetected: stored.locationDetected === true && hasValidCoordinates,
      showHijriDate:
        typeof stored.showHijriDate === 'boolean'
          ? stored.showHijriDate
          : DEFAULT_SETTINGS.showHijriDate,
      timeFormat24h:
        typeof stored.timeFormat24h === 'boolean'
          ? stored.timeFormat24h
          : DEFAULT_SETTINGS.timeFormat24h,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
}

// Throttle localStorage writes to once per second, but keep the newest value
// so a quick tab close cannot lose the last change (flush on pagehide).
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
let pendingSettings: AppSettings | null = null;

function flushSettingsSave() {
  if (!pendingSettings) return;
  if (saveTimeout) {
    clearTimeout(saveTimeout);
    saveTimeout = null;
  }
  saveSettings(pendingSettings);
  pendingSettings = null;
}

function throttledSave(settings: AppSettings) {
  pendingSettings = settings;
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => {
    saveTimeout = null;
    flushSettingsSave();
  }, 1000);
}

// ─── Context ────────────────────────────────────────────────────────

interface SettingsContextValue {
  settings: AppSettings;
  /** True once localStorage has been read (avoid rendering stale defaults). */
  hydrated: boolean;
  detecting: boolean;
  locationError: GeolocationErrorCode | null;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  /** Re-request geolocation (the Retry action must call this, not a refetch). */
  detectLocation: () => Promise<boolean>;
  /** Apply a manually chosen city/coordinates. */
  applyLocation: (lat: number, lon: number, name: string) => void;
  clearLocationError: () => void;
  prayerMethods: PrayerCalcMethod[];
  currentMethod: PrayerCalcMethod | undefined;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

/**
 * Accept both the current flattened API shape and the legacy
 * `{ id, name, displayName, params }` payload that may still be sitting in a
 * shared cache for up to an hour after a deploy. Missing fields fall back to
 * the static method so Settings can never crash on `undefined.toLowerCase()`.
 */
function normalizePrayerMethods(raw: unknown): PrayerCalcMethod[] {
  if (!Array.isArray(raw)) return [];

  const methods: PrayerCalcMethod[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || !row.id) continue;

    const base = PRAYER_METHODS.find((method) => method.id === row.id);
    const params =
      row.params && typeof row.params === 'object'
        ? (row.params as Record<string, unknown>)
        : {};

    const ishaMinutes =
      typeof row.ishaMinutes === 'number'
        ? row.ishaMinutes
        : typeof params.ishaMinutes === 'number'
          ? params.ishaMinutes
          : base?.ishaMinutes;
    const rawIshaAngle =
      row.ishaAngle === null
        ? null
        : typeof row.ishaAngle === 'number'
          ? row.ishaAngle
          : typeof params.ishaAngle === 'number'
            ? params.ishaAngle
            : (base?.ishaAngle ?? null);
    const ishaAngle = rawIshaAngle === null && ishaMinutes === undefined ? 17 : rawIshaAngle;

    methods.push({
      id: row.id,
      name:
        typeof row.name === 'string' && row.name
          ? row.name
          : base?.name ?? (typeof row.displayName === 'string' ? row.displayName : row.id),
      shortName:
        typeof row.shortName === 'string' && row.shortName
          ? row.shortName
          : (typeof row.displayName === 'string' && row.displayName
              ? row.displayName
              : base?.shortName ?? row.id),
      fajrAngle:
        typeof row.fajrAngle === 'number'
          ? row.fajrAngle
          : typeof params.fajrAngle === 'number'
            ? params.fajrAngle
            : (base?.fajrAngle ?? 18),
      ishaAngle,
      ...(ishaMinutes !== undefined ? { ishaMinutes } : {}),
      description:
        typeof row.description === 'string'
          ? row.description
          : (typeof params.description === 'string' ? params.description : base?.description ?? ''),
    });
  }

  return methods;
}

async function fetchPrayerMethods(): Promise<PrayerCalcMethod[]> {
  try {
    const res = await fetch('/api/prayer-methods', {
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    const methods = normalizePrayerMethods(data.methods);
    if (methods.length > 0) {
      return methods;
    }
  } catch {
    /* ignore */
  }
  return PRAYER_METHODS;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [locationError, setLocationError] = useState<GeolocationErrorCode | null>(null);
  const [prayerMethods, setPrayerMethods] = useState<PrayerCalcMethod[]>(PRAYER_METHODS);

  const mountedRef = useRef(true);
  /** Only the latest detection/manual selection may write async results. */
  const detectSeqRef = useRef(0);
  const autoDetectRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Load prayer methods on mount
  useEffect(() => {
    let cancelled = false;
    fetchPrayerMethods().then((methods) => {
      if (!cancelled) setPrayerMethods(methods);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * Resolve the IANA zone for coordinates in the background. The lookup table
   * is imported lazily; the numeric longitude estimate remains until then.
   */
  const resolveTimeZone = useCallback(
    async (lat: number, lon: number, seq: number) => {
      const timezoneName = await lookupTimeZone(lat, lon);
      if (!mountedRef.current || seq !== detectSeqRef.current) return;
      if (!timezoneName) return;
      const timezone = getTimeZoneOffsetHours(timezoneName);
      if (timezone === null) return;
      setSettings((prev) =>
        prev.latitude === lat &&
        prev.longitude === lon &&
        (prev.timezoneName !== timezoneName || prev.timezone !== timezone)
          ? { ...prev, timezoneName, timezone }
          : prev
      );
    },
    []
  );

  const applyLocation = useCallback((lat: number, lon: number, name: string) => {
    const seq = ++detectSeqRef.current; // cancel any in-flight detection result
    const roundedLat = Number(lat.toFixed(4));
    const roundedLon = Number(lon.toFixed(4));
    const timezone = Math.round((roundedLon / 15) * 2) / 2;
    setDetecting(false);
    setLocationError(null);
    setSettings((prev) => ({
      ...prev,
      latitude: roundedLat,
      longitude: roundedLon,
      timezone,
      timezoneName: null,
      locationName: name.trim() || coordinateName(roundedLat, roundedLon),
      locationDetected: true,
    }));
    void resolveTimeZone(roundedLat, roundedLon, seq);
  }, [resolveTimeZone]);

  const detectLocation = useCallback(async (): Promise<boolean> => {
    const seq = ++detectSeqRef.current;
    setDetecting(true);
    setLocationError(null);

    try {
      const position = await getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000,
      });
      if (!mountedRef.current || seq !== detectSeqRef.current) return false;

      const lat = Number(position.coords.latitude.toFixed(4));
      const lon = Number(position.coords.longitude.toFixed(4));
      // The device zone is a good first guess for GPS coordinates; the lazy
      // IANA lookup below corrects it when the device zone was set manually.
      const guessZone = deviceTimeZone();
      const timezone =
        getTimeZoneOffsetHours(guessZone) ?? Math.round((lon / 15) * 2) / 2;

      // Apply coordinates immediately so prayer times update without waiting
      // for the reverse-geocode request. Use a coordinate label until the
      // city name arrives (never leave the previous city's name on new coords).
      setSettings((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lon,
        timezone,
        timezoneName: guessZone,
        locationName: coordinateName(lat, lon),
        locationDetected: true,
      }));
      setDetecting(false);
      setLocationError(null);
      void resolveTimeZone(lat, lon, seq);

      // Resolve the city name in the background. Guard against a manual
      // selection (or another detection) racing this request.
      void (async () => {
        try {
          const name = await reverseGeocodeCached(lat, lon);
          if (!mountedRef.current || seq !== detectSeqRef.current) return;
          setSettings((prev) =>
            prev.latitude === lat && prev.longitude === lon
              ? { ...prev, locationName: name }
              : prev
          );
        } catch {
          /* keep the coordinate fallback / previous name */
        }
      })();

      return true;
    } catch (error) {
      if (!mountedRef.current || seq !== detectSeqRef.current) return false;
      // Keep the previous (or default) coordinates; the UI explains the
      // failure and offers the manual picker.
      setDetecting(false);
      setLocationError(getGeolocationErrorCode(error));
      return false;
    }
  }, [resolveTimeZone]);

  // Load from localStorage on mount, then auto-detect once if never detected.
  useEffect(() => {
    const loaded = loadSettings();
    setSettings(loaded);
    setHydrated(true);

    if (!loaded.locationDetected && !autoDetectRef.current) {
      autoDetectRef.current = true;
      void detectLocation();
    } else if (!loaded.timezoneName) {
      // Upgrade settings saved before IANA zones were stored (their numeric
      // offset may have been guessed from longitude).
      const seq = ++detectSeqRef.current;
      void resolveTimeZone(loaded.latitude, loaded.longitude, seq);
    }
  }, [detectLocation, resolveTimeZone]);

  // Persist on change (throttled), only after hydration.
  useEffect(() => {
    if (hydrated) {
      throttledSave(settings);
    }
  }, [settings, hydrated]);

  // A quick tab close within the 1s throttle window must not lose the last
  // change. pagehide is reliable on mobile Safari; visibilitychange covers
  // app-switch/background cases.
  useEffect(() => {
    const flush = () => flushSettingsSave();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    const seq = ++detectSeqRef.current;
    setDetecting(false);
    setLocationError(null);
    setSettings(DEFAULT_SETTINGS);
    void resolveTimeZone(
      DEFAULT_SETTINGS.latitude,
      DEFAULT_SETTINGS.longitude,
      seq
    );
  }, [resolveTimeZone]);

  const clearLocationError = useCallback(() => setLocationError(null), []);

  const currentMethod = prayerMethods.find((m) => m.id === settings.methodId);

  return (
    <SettingsContext.Provider
      value={{
        settings,
        hydrated,
        detecting,
        locationError,
        updateSettings,
        resetSettings,
        detectLocation,
        applyLocation,
        clearLocationError,
        prayerMethods,
        currentMethod,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useAppSettings must be used within SettingsProvider');
  return ctx;
}
