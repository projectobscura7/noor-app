'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { getPrayerTimes, getNextPrayer, type PrayerTimes } from '@/lib/prayer-times';
import { gregorianToHijri } from '@/lib/hijri-date';
import { useAppSettings } from '@/lib/app-settings';

interface ApiHijri {
  day: string;
  month: string;
  year: string;
  formatted: string;
}

interface CachedEntry {
  timings: PrayerTimes;
  hijri: ApiHijri | null;
  date: string; // YYYY-MM-DD
  timestamp: number;
}

interface PrayerTimesResult {
  timings: PrayerTimes | null;
  nextPrayer: { name: string; time: string; timeUntil: string } | null;
  hijri: ApiHijri | null;
  loading: boolean;
  source: 'api' | 'local' | 'cache';
  error: string | null;
  refresh: () => void;
  isOnline: boolean;
}

const CACHE_KEY = 'noor-prayer-cache';
const CACHE_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

function loadCache(): Record<string, CachedEntry> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveCache(cache: Record<string, CachedEntry>) {
  try {
    // Clean entries older than 7 days
    const now = Date.now();
    for (const key of Object.keys(cache)) {
      if (now - cache[key].timestamp > CACHE_MAX_AGE) delete cache[key];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch { /* storage full — ignore */ }
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function usePrayerTimes(): PrayerTimesResult {
  const { settings } = useAppSettings();
  const [timings, setTimings] = useState<PrayerTimes | null>(null);
  const [nextPrayer, setNextPrayer] = useState<{ name: string; time: string; timeUntil: string } | null>(null);
  const [hijri, setHijri] = useState<ApiHijri | null>(null);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState<'api' | 'local' | 'cache'>('local');
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isOnline, setIsOnline] = useState(true);

  const refresh = useCallback(() => setRefreshKey(k => k + 1), []);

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

  // Auto-refresh when coming back online
  useEffect(() => {
    if (isOnline && source === 'local') {
      refresh();
    }
  }, [isOnline]); // eslint-disable-line react-hooks/exhaustive-deps

  // Build fetch URL from settings
  const apiUrl = useMemo(() => {
    const params = new URLSearchParams({
      latitude: settings.latitude.toString(),
      longitude: settings.longitude.toString(),
      method: settings.methodId,
      asrMethod: settings.asrMethod,
    });
    return `/api/prayer-times?${params.toString()}`;
  }, [settings.latitude, settings.longitude, settings.methodId, settings.asrMethod]);

  useEffect(() => {
    let cancelled = false;

    const fetchData = async () => {
      setLoading(true);
      setError(null);

      const key = todayKey();
      const cache = loadCache();
      const cached = cache[key];

      // Show cached data immediately if available
      if (cached) {
        setTimings(cached.timings);
        setNextPrayer(getNextPrayer(cached.timings));
        if (cached.hijri) setHijri(cached.hijri);
        setSource('cache');
      }

      // If offline, use cache or local calculation
      if (!navigator.onLine) {
        if (cached) {
          // Already shown above
          setLoading(false);
          return;
        }
        // No cache — compute locally
        const local = getPrayerTimes({
          latitude: settings.latitude,
          longitude: settings.longitude,
          timezone: settings.timezone,
          methodId: settings.methodId,
          asrMethod: settings.asrMethod,
        });
        if (cancelled) return;
        setTimings(local);
        setNextPrayer(getNextPrayer(local));
        setSource('local');
        setError('Offline — using local calculation');
        setLoading(false);
        return;
      }

      // Online — try API with timeout
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 4000);

        const res = await fetch(apiUrl, { signal: controller.signal });
        clearTimeout(timeout);

        if (!res.ok) throw new Error(`API ${res.status}`);
        const data = await res.json();

        if (cancelled) return;

        if (data.timings) {
          setTimings(data.timings);
          setNextPrayer(getNextPrayer(data.timings));
          setSource('api');

          // Build hijri data
          let hijriData: ApiHijri | null = null;
          if (data.hijri) {
            hijriData = data.hijri;
            setHijri(data.hijri);
          } else {
            const localHijri = gregorianToHijri(new Date());
            hijriData = {
              day: String(localHijri.day),
              month: localHijri.month,
              year: String(localHijri.year),
              formatted: localHijri.formatted,
            };
          }

          // Save to cache
          const newCache = loadCache();
          newCache[key] = {
            timings: data.timings,
            hijri: hijriData,
            date: key,
            timestamp: Date.now(),
          };
          saveCache(newCache);
        } else {
          throw new Error('No timings in response');
        }
      } catch {
        if (cancelled) return;
        // Fallback chain: cache → local calculation
        if (!cached) {
          const local = getPrayerTimes({
            latitude: settings.latitude,
            longitude: settings.longitude,
            timezone: settings.timezone,
            methodId: settings.methodId,
            asrMethod: settings.asrMethod,
          });
          setTimings(local);
          setNextPrayer(getNextPrayer(local));
          setSource('local');
          setError('Using offline calculation');
        }
        // If we already showed cached data, keep it
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [apiUrl, refreshKey, settings]);

  return { timings, nextPrayer, hijri, loading, source, error, refresh, isOnline };
}
