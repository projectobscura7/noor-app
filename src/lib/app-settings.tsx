'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { PRAYER_METHODS, DEFAULT_METHOD_ID, DEFAULT_ASR_METHOD, type AsrMethod, type PrayerCalcMethod } from '@/lib/prayer-times';
import { reverseGeocodeCached } from '@/lib/geocode';
import {
  getCurrentPosition,
  getGeolocationErrorCode,
  type GeolocationErrorCode,
} from '@/lib/geolocation';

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
  timezone: number;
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

const DEFAULT_SETTINGS: AppSettings = {
  methodId: process.env.NEXT_PUBLIC_DEFAULT_PRAYER_METHOD || DEFAULT_METHOD_ID,
  asrMethod: (process.env.NEXT_PUBLIC_DEFAULT_ASR_METHOD as AsrMethod | undefined) || DEFAULT_ASR_METHOD,
  latitude: envNumber(process.env.NEXT_PUBLIC_DEFAULT_LATITUDE, 41.7),
  longitude: envNumber(process.env.NEXT_PUBLIC_DEFAULT_LONGITUDE, 44.8),
  timezone: envNumber(process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE, 4),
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
    // Older builds stored `-longitude / 15` (wrong sign), producing offsets
    // like UTC-3.5 for Baku. Recompute when the sign contradicts longitude.
    const tz =
      (lon >= 0 && tzRaw < 0) || (lon < 0 && tzRaw > 0)
        ? Math.round((lon / 15) * 2) / 2
        : tzRaw;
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

// Throttle localStorage writes to once per second
let saveTimeout: ReturnType<typeof setTimeout> | null = null;
function throttledSave(settings: AppSettings) {
  if (saveTimeout) clearTimeout(saveTimeout);
  saveTimeout = setTimeout(() => saveSettings(settings), 1000);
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

  const applyLocation = useCallback((lat: number, lon: number, name: string) => {
    detectSeqRef.current += 1; // cancel any in-flight detection result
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
      locationName: name.trim() || coordinateName(roundedLat, roundedLon),
      locationDetected: true,
    }));
  }, []);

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
      const timezone = Math.round((lon / 15) * 2) / 2;

      // Apply coordinates immediately so prayer times update without waiting
      // for the reverse-geocode request. Use a coordinate label until the
      // city name arrives (never leave the previous city's name on new coords).
      setSettings((prev) => ({
        ...prev,
        latitude: lat,
        longitude: lon,
        timezone,
        locationName: coordinateName(lat, lon),
        locationDetected: true,
      }));
      setDetecting(false);
      setLocationError(null);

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
  }, []);

  // Load from localStorage on mount, then auto-detect once if never detected.
  useEffect(() => {
    const loaded = loadSettings();
    setSettings(loaded);
    setHydrated(true);

    if (!loaded.locationDetected && !autoDetectRef.current) {
      autoDetectRef.current = true;
      void detectLocation();
    }
  }, [detectLocation]);

  // Persist on change (throttled), only after hydration.
  useEffect(() => {
    if (hydrated) {
      throttledSave(settings);
    }
  }, [settings, hydrated]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    detectSeqRef.current += 1;
    setDetecting(false);
    setLocationError(null);
    setSettings(DEFAULT_SETTINGS);
  }, []);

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
