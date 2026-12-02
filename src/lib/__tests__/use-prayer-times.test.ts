// @vitest-environment jsdom
/**
 * usePrayerTimes — API fetch, cache freshness, offline fallback and
 * timezone/DST reconciliation.
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

const h = vi.hoisted(() => {
  const settings = {
    latitude: 40.4,
    longitude: 49.8,
    timezone: 4,
    timezoneName: 'Asia/Baku',
    methodId: 'mwl',
    asrMethod: "Shafi'i",
  };
  const state = {
    hydrated: true,
    updateSettings: vi.fn(),
    settings,
  };
  return {
    state,
    getPrayerTimes: vi.fn(),
    getNextPrayer: vi.fn(),
    gregorianToHijri: vi.fn(),
  };
});

vi.mock('@/lib/app-settings', () => ({ useAppSettings: () => h.state }));
vi.mock('@/lib/prayer-times', () => ({
  getPrayerTimes: h.getPrayerTimes,
  getNextPrayer: h.getNextPrayer,
}));
vi.mock('@/lib/hijri-date', () => ({ gregorianToHijri: h.gregorianToHijri }));
vi.mock('@/lib/timezone', () => ({
  todayKeyInZone: () => '2026-06-15',
  dateFromKey: () => new Date(2026, 5, 15),
  millisecondsUntilNextMidnight: () => 86_400_000,
  normalizeTimeZone: (value: unknown) => (typeof value === 'string' && value ? value : null),
  getTimeZoneOffsetHours: (name: unknown) =>
    name === 'Asia/Baku' ? 4 : name === 'Europe/Moscow' ? 3 : null,
}));

import { usePrayerTimes } from '@/hooks/use-prayer-times';

const CACHE_KEY = 'noor-prayer-cache-v2';
const cacheKey = "v3:2026-06-15:40.40:49.80:mwl:Shafi'i";

const LOCAL_TIMINGS = {
  fajr: '3:05 AM',
  sunrise: '5:09 AM',
  dhuhr: '12:40 PM',
  asr: '4:40 PM',
  maghrib: '8:12 PM',
  isha: '10:07 PM',
};
const API_TIMINGS = {
  fajr: '3:06 AM',
  sunrise: '5:10 AM',
  dhuhr: '12:41 PM',
  asr: '4:41 PM',
  maghrib: '8:13 PM',
  isha: '10:08 PM',
};
const CACHED_TIMINGS = { ...LOCAL_TIMINGS, fajr: '3:00 AM' };
const HIJRI = { day: '29', month: '12', year: '1447', formatted: '29 Dhū al-Ḥijjah 1447 AH' };
const LOCAL_HIJRI = {
  day: 15,
  month: 6,
  year: 1447,
  formatted: '15 June 1447 AH',
  monthName: 'June',
  monthNameAr: 'يونيو',
};

let fetchMock: ReturnType<typeof vi.fn>;

function setOnline(value: boolean) {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => value });
}

function seedCache(entries: Record<string, unknown>) {
  localStorage.setItem(CACHE_KEY, JSON.stringify(entries));
}

function cachedEntry(patch: Record<string, unknown> = {}) {
  return {
    timings: CACHED_TIMINGS,
    hijri: HIJRI,
    date: '2026-06-15',
    timestamp: Date.now(),
    ...patch,
  };
}

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  setOnline(true);
  h.state.hydrated = true;
  h.state.updateSettings.mockReset();
  Object.assign(h.state.settings, {
    latitude: 40.4,
    longitude: 49.8,
    timezone: 4,
    timezoneName: 'Asia/Baku',
    methodId: 'mwl',
    asrMethod: "Shafi'i",
  });
  h.getPrayerTimes.mockReset().mockReturnValue(LOCAL_TIMINGS);
  h.getNextPrayer.mockReset().mockReturnValue({ name: 'Fajr', time: '3:05 AM', timeUntil: '2h 0m' });
  h.gregorianToHijri.mockReset().mockReturnValue(LOCAL_HIJRI);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function apiPayload(overrides: Record<string, unknown> = {}) {
  return {
    timings: API_TIMINGS,
    hijri: HIJRI,
    meta: { timezone: 'Asia/Baku' },
    ...overrides,
  };
}

describe('hydration and cache', () => {
  it('does not fetch until settings are hydrated', async () => {
    h.state.hydrated = false;
    const { result } = renderHook(() => usePrayerTimes());
    expect(result.current.loading).toBe(true);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves a fresh same-day cache without fetching', async () => {
    seedCache({ [cacheKey]: cachedEntry() });
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.timings).toEqual(CACHED_TIMINGS);
    expect(result.current.source).toBe('cache');
    expect(result.current.hijri).toEqual(HIJRI);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refetches a fresh cache when refresh() is called', async () => {
    seedCache({ [cacheKey]: cachedEntry() });
    fetchMock.mockResolvedValue(jsonResponse(apiPayload()));

    const { result } = renderHook(() => usePrayerTimes());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(fetchMock).not.toHaveBeenCalled();

    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.source).toBe('api'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps stale cached data when the refetch fails', async () => {
    seedCache({ [cacheKey]: cachedEntry({ timestamp: Date.now() - 8 * 24 * 60 * 60 * 1000 }) });
    fetchMock.mockRejectedValue(new Error('offline'));

    const { result } = renderHook(() => usePrayerTimes());
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(result.current.loading).toBe(false));

    expect(result.current.timings).toEqual(CACHED_TIMINGS);
    expect(result.current.source).toBe('cache');
    expect(result.current.error).toBeNull();
  });
});

describe('online API', () => {
  it('uses API timings and caches the response', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(apiPayload()));
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.source).toBe('api'));
    expect(result.current.timings).toEqual(API_TIMINGS);
    expect(result.current.hijri).toEqual(HIJRI);
    expect(result.current.error).toBeNull();

    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain('/api/prayer-times?');
    expect(url).toContain('latitude=40.4');
    expect(url).toContain('method=mwl');
    expect(url).toContain('date=2026-06-15');

    const cache = JSON.parse(localStorage.getItem(CACHE_KEY)!);
    expect(cache[cacheKey]).toMatchObject({ timings: API_TIMINGS, date: '2026-06-15' });
    expect(typeof cache[cacheKey].timestamp).toBe('number');
    expect(h.state.updateSettings).not.toHaveBeenCalled();
  });

  it('adopts the upstream IANA zone when it differs', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(apiPayload({ meta: { timezone: 'Europe/Moscow' } })));
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.source).toBe('api'));
    expect(h.state.updateSettings).toHaveBeenCalledWith({
      timezoneName: 'Europe/Moscow',
      timezone: 3,
    });
  });

  it('falls back to the local Hijri converter when the API omits it', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(apiPayload({ hijri: undefined })));
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.source).toBe('api'));
    expect(h.gregorianToHijri).toHaveBeenCalled();
    expect(result.current.hijri).toMatchObject({ day: '15', formatted: '15 June 1447 AH' });
  });

  it('prunes cache entries older than the seven-day window', async () => {
    seedCache({
      'old-key': cachedEntry({ timestamp: Date.now() - 10 * 24 * 60 * 60 * 1000 }),
      [cacheKey]: cachedEntry({ timestamp: Date.now() - 8 * 24 * 60 * 60 * 1000 }),
    });
    fetchMock.mockResolvedValueOnce(jsonResponse(apiPayload()));

    const { result } = renderHook(() => usePrayerTimes());
    await waitFor(() => expect(result.current.source).toBe('api'));

    await waitFor(() => {
      const cache = JSON.parse(localStorage.getItem(CACHE_KEY)!);
      expect(cache['old-key']).toBeUndefined();
      expect(cache[cacheKey]).toBeDefined();
    });
  });
});

describe('offline and failure fallbacks', () => {
  it('uses the local calculation when offline without a cache', async () => {
    setOnline(false);
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.source).toBe('local');
    expect(result.current.timings).toEqual(LOCAL_TIMINGS);
    expect(result.current.error).toBe('Offline — using local calculation');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.getPrayerTimes).toHaveBeenCalledWith(
      expect.objectContaining({
        date: expect.any(Date),
        latitude: 40.4,
        longitude: 49.8,
        timezone: 4,
        methodId: 'mwl',
        asrMethod: "Shafi'i",
      })
    );
  });

  it('shows cached timings while offline', async () => {
    setOnline(false);
    seedCache({ [cacheKey]: cachedEntry() });
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.source).toBe('cache');
    expect(result.current.timings).toEqual(CACHED_TIMINGS);
    expect(result.current.error).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('falls back to the local calculation when the API throws', async () => {
    fetchMock.mockRejectedValue(new Error('down'));
    const { result } = renderHook(() => usePrayerTimes());

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await waitFor(() => expect(result.current.error).toBe('Using offline calculation'));
    expect(result.current.timings).toEqual(LOCAL_TIMINGS);
  });

  it('falls back on a non-OK response and on a payload without timings', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 502 }));
    const first = renderHook(() => usePrayerTimes());
    await waitFor(() => expect(first.result.current.error).toBe('Using offline calculation'));
    first.unmount();

    fetchMock.mockReset().mockResolvedValueOnce(jsonResponse({ notTimings: true }));
    const second = renderHook(() => usePrayerTimes());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(second.result.current.error).toBe('Using offline calculation'));
    expect(second.result.current.source).toBe('local');
  });
});
