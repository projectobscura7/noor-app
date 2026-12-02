'use client';

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getPrayerTimes, getNextPrayer, type PrayerTimes } from '@/lib/prayer-times';
import { gregorianToHijri } from '@/lib/hijri-date';
import { useAppSettings } from '@/lib/app-settings';
import {
  dateFromKey,
  getTimeZoneOffsetHours,
  millisecondsUntilNextMidnight,
  normalizeTimeZone,
  todayKeyInZone,
} from '@/lib/timezone';

interface ApiHijri {
  day: string;
  month: string;
  year: string;
  formatted: string;
  full?: string;
  fullAr?: string;
}

interface CachedEntry {
  timings: PrayerTimes;
  hijri: ApiHijri | null;
  date: string;
  timestamp: number;
}

interface PrayerTimesResult {
  timings: PrayerTimes | null;
  nextPrayer: { name: string; time: string; timeUntil: string } | null;
  hijri: ApiHijri | null;
  /** Local `YYYY-MM-DD` the upstream Hijri date belongs to. */
  hijriDate: string | null;
  loading: boolean;
  source: 'api' | 'local' | 'cache';
  error: string | null;
  refresh: () => void;
  isOnline: boolean;
}

// v2 keys include the location + method, so a cached entry for the default
// city can never be shown after the user selects another city.
const CACHE_KEY = 'noor-prayer-cache-v2';
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days
/** Reuse a same-day API response for this long before refetching. */
const CACHE_FRESH_MS = 30 * 60 * 1000; // 30 minutes

function loadCache(): Record<string, CachedEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, CachedEntry>) : {};
  } catch {
    return {};
  }
}

function saveCache(cache: Record<string, CachedEntry>) {
  try {
    const now = Date.now();
    for (const key of Object.keys(cache)) {
      if (now - cache[key].timestamp > CACHE_MAX_AGE) delete cache[key];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* storage full — ignore */
  }
}

function localHijri(date: Date): ApiHijri {
  const h = gregorianToHijri(date);
  return {
    day: String(h.day),
    month: String(h.month),
    year: String(h.year),
    formatted: h.formatted,
    full: `${h.day} ${h.monthName} ${h.year} AH`,
    fullAr: `${h.day} ${h.monthNameAr} ${h.year} هـ`,
  };
}

export function usePrayerTimes(): PrayerTimesResult {
  const { settings, hydrated, updateSettings } = useAppSettings();
  const { latitude, longitude, timezone, timezoneName, methodId, asrMethod } = settings;

  const [timings, setTimings] = useState<PrayerTimes | null>(null);
  const [nextPrayer, setNextPrayer] = useState<PrayerTimesResult['nextPrayer']>(null);
  const [hijri, setHijri] = useState<ApiHijri | null>(null);
  const [hijriDate, setHijriDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'api' | 'local' | 'cache'>('local');
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isOnline, setIsOnline] = useState(true);

  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Roll the date key, timings and Hijri date over just after midnight at the
  // selected location (not the device's midnight).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      timer = setTimeout(() => {
        refresh();
        schedule();
      }, millisecondsUntilNextMidnight(timezoneName));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [refresh, timezoneName]);

  // Track online status
  useEffect(() => {
    const update = () => setIsOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  /** Calendar date at the selected location. */
  const dateKey = todayKeyInZone(timezoneName);

  const apiUrl = useMemo(() => {
    const params = new URLSearchParams({
      latitude: latitude.toString(),
      longitude: longitude.toString(),
      method: methodId,
      asrMethod,
      date: dateKey,
    });
    return `/api/prayer-times?${params.toString()}`;
  }, [latitude, longitude, methodId, asrMethod, dateKey]);

  /** Cache key includes location + method + location-local date. */
  const cacheKey = `v3:${dateKey}:${latitude.toFixed(2)}:${longitude.toFixed(2)}:${methodId}:${asrMethod}`;

  const lastKeyRef = useRef<string | null>(null);

  useEffect(() => {
    // Wait until persisted settings have loaded; otherwise the first request
    // would use the built-in default city.
    if (!hydrated) return;

    let cancelled = false;
    const controller = new AbortController();

    // Location/method/day changed: drop the previous city's timings so they
    // are never shown under the new location label while loading.
    if (lastKeyRef.current !== cacheKey) {
      lastKeyRef.current = cacheKey;
      setTimings(null);
      setNextPrayer(null);
      setHijri(null);
      setHijriDate(null);
      setSource('local');
    }

    const fetchData = async () => {
      setLoading(true);
      setError(null);

      const targetDate = dateFromKey(dateKey) ?? new Date();
      const cache = loadCache();
      const cached = cache[cacheKey];

      // Show cached data immediately if available
      if (cached) {
        setTimings(cached.timings);
        setNextPrayer(getNextPrayer(cached.timings, { timezone }));
        setHijri(cached.hijri);
        setHijriDate(cached.date || null);
        setSource('cache');
      }

      // Same-day API data stays valid all day; only re-fetch on an explicit
      // refresh (refreshKey > 0), a location/method change, or after 30 min.
      if (cached && refreshKey === 0 && Date.now() - cached.timestamp < CACHE_FRESH_MS) {
        if (!cancelled) setLoading(false);
        return;
      }

      const calculateLocal = () => {
        const local = getPrayerTimes({
          date: targetDate,
          latitude,
          longitude,
          timezone,
          methodId,
          asrMethod,
        });
        if (cancelled) return;
        setTimings(local);
        setNextPrayer(getNextPrayer(local, { timezone }));
        setHijri(localHijri(targetDate));
        setHijriDate(dateKey);
        setSource('local');
      };

      // If offline, use cache or local calculation
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (!cached) {
          calculateLocal();
          setError('Offline — using local calculation');
        }
        if (!cancelled) setLoading(false);
        return;
      }

      // Online — try API with timeout; fall back to cache/local calculation.
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const res = await fetch(apiUrl, { signal: controller.signal });
        if (cancelled) return;
        if (!res.ok) throw new Error(`API ${res.status}`);
        const data = await res.json();
        if (cancelled) return;

        if (!data.timings) throw new Error('No timings in response');

        setTimings(data.timings);
        setNextPrayer(getNextPrayer(data.timings, { timezone }));
        setSource('api');
        setError(null);

        const hijriData: ApiHijri = data.hijri ?? localHijri(targetDate);
        const fetchedFor = dateKey;
        setHijri(hijriData);
        setHijriDate(fetchedFor);

        // Aladhan reports the IANA zone for these coordinates. Persist it so
        // offline calculations and the calendar honor DST and real offsets.
        const apiTimeZone = normalizeTimeZone(data.meta?.timezone);
        const apiOffset = apiTimeZone
          ? getTimeZoneOffsetHours(apiTimeZone, targetDate)
          : null;
        if (
          apiTimeZone &&
          apiOffset !== null &&
          (apiTimeZone !== timezoneName || apiOffset !== timezone)
        ) {
          updateSettings({ timezoneName: apiTimeZone, timezone: apiOffset });
        }

        const newCache = loadCache();
        newCache[cacheKey] = {
          timings: data.timings,
          hijri: hijriData,
          date: fetchedFor,
          timestamp: Date.now(),
        };
        saveCache(newCache);
      } catch {
        if (cancelled) return;
        // The fallback chain must never leave the home without times.
        if (!cached) {
          calculateLocal();
          setError('Using offline calculation');
        }
      } finally {
        clearTimeout(timeout);
        if (!cancelled) setLoading(false);
      }
    };

    void fetchData();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [hydrated, apiUrl, cacheKey, timezone, timezoneName, latitude, longitude, methodId, asrMethod, dateKey, refreshKey, isOnline, updateSettings]);

  return { timings, nextPrayer, hijri, hijriDate, loading, source, error, refresh, isOnline };
}
