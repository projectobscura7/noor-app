'use client';

import { createContext, useContext, useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { PRAYER_METHODS, DEFAULT_METHOD_ID, DEFAULT_ASR_METHOD, type AsrMethod, type PrayerCalcMethod } from '@/lib/prayer-times';
import { reverseGeocodeCached } from '@/lib/geocode';

// ─── Settings Shape ─────────────────────────────────────────────────
// NOTE: Quran display/reading settings live in useQuranStore.settings (Zustand).
// This context handles ONLY prayer, location, and appearance settings.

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

const DEFAULT_SETTINGS: AppSettings = {
  methodId: process.env.NEXT_PUBLIC_DEFAULT_PRAYER_METHOD || DEFAULT_METHOD_ID,
  asrMethod: (process.env.NEXT_PUBLIC_DEFAULT_ASR_METHOD as AsrMethod | undefined) || DEFAULT_ASR_METHOD,
  latitude: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_LATITUDE || '') || 41.7,
  longitude: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_LONGITUDE || '') || 44.8,
  timezone: parseFloat(process.env.NEXT_PUBLIC_DEFAULT_TIMEZONE || '') || 4,
  locationName: process.env.NEXT_PUBLIC_DEFAULT_LOCATION_NAME || 'Tbilisi, Georgia',
  locationDetected: false,
  showHijriDate: true,
  timeFormat24h: false,
};

function loadSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const storedStr = localStorage.getItem(STORAGE_KEY);
    const stored = storedStr ? JSON.parse(storedStr) : {};
    // Only merge known keys (ignore stale Quran fields from older versions)
    const cleaned: Partial<AppSettings> = {};
    const knownKeys = new Set(Object.keys(DEFAULT_SETTINGS));
    for (const key of knownKeys) {
      if (key in stored) (cleaned as Record<string, unknown>)[key] = stored[key];
    }
    return { ...DEFAULT_SETTINGS, ...cleaned };
  } catch { /* ignore */ }
  return DEFAULT_SETTINGS;
}

function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch { /* ignore */ }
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
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  prayerMethods: PrayerCalcMethod[];
  currentMethod: PrayerCalcMethod | undefined;
  detecting: boolean;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

async function fetchPrayerMethods(): Promise<PrayerCalcMethod[]> {
  try {
    const res = await fetch('/api/prayer-methods', {
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) throw new Error('Failed to fetch');
    const data = await res.json();
    if (data.methods && data.methods.length > 0) {
      return data.methods;
    }
  } catch { /* ignore */ }
  return PRAYER_METHODS;
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [mounted, setMounted] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [prayerMethods, setPrayerMethods] = useState<PrayerCalcMethod[]>(PRAYER_METHODS);
  const detectDoneRef = useRef(false);

  // Load prayer methods on mount
  useEffect(() => {
    let cancelled = false;
    fetchPrayerMethods().then(methods => {
      if (!cancelled) setPrayerMethods(methods);
    });
    return () => { cancelled = true; };
  }, []);

  // Load from localStorage on mount
  useEffect(() => {
    const loaded = loadSettings();
    setSettings(loaded);
    setMounted(true);

    // Auto-detect location if never detected before
    if (!loaded.locationDetected && !detectDoneRef.current) {
      detectDoneRef.current = true;
      if ('geolocation' in navigator) {
        setDetecting(true);
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = parseFloat(pos.coords.latitude.toFixed(4));
            const lon = parseFloat(pos.coords.longitude.toFixed(4));
            const tz = -pos.coords.longitude / 15;
            const tzRounded = Math.round(tz * 2) / 2;

            const name = await reverseGeocodeCached(lat, lon);

            setSettings(prev => ({
              ...prev,
              latitude: lat,
              longitude: lon,
              timezone: tzRounded,
              locationName: name,
              locationDetected: true,
            }));
            setDetecting(false);
          },
          () => {
            setDetecting(false);
          },
          { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 }
        );
      }
    }
  }, []);

  // Persist on change (throttled to avoid hammering localStorage during slider drags)
  useEffect(() => {
    if (mounted) {
      throttledSave(settings);
    }
  }, [settings, mounted]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings(prev => ({ ...prev, ...partial }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const currentMethod = prayerMethods.find(m => m.id === settings.methodId);

  return (
    <SettingsContext.Provider value={{ settings, updateSettings, resetSettings, prayerMethods, currentMethod, detecting }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useAppSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useAppSettings must be used within SettingsProvider');
  return ctx;
}
