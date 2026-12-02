// @vitest-environment jsdom
/**
 * useLocalPrayerLog — offline storage, per-account sync and stats.
 *
 * `getSession` and `fetch` are mocked; the real merge helper runs so the
 * pull/merge/upload contract is exercised end-to-end.
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

const h = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('next-auth/react', () => ({ getSession: h.getSession }));

import { useLocalPrayerLog, type PrayerLog } from '@/hooks/use-local-prayer-log';

const LOGS_KEY = 'noor-prayer-logs';
const DIRTY_KEY = 'noor-prayer-log-dirty';
const USER_KEY = 'noor-prayer-log-sync-user';

let fetchMock: ReturnType<typeof vi.fn>;

function todayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function entry(date: string, patch: Partial<PrayerLog> = {}): PrayerLog {
  return {
    id: `local-${date}`,
    date,
    fajr: false,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    sunnah: 0,
    quranPages: 0,
    notes: '',
    updatedAt: '2026-06-15T10:00:00.000Z',
    ...patch,
  };
}

function postCalls() {
  return fetchMock.mock.calls.filter((call) => call[1]?.method === 'POST');
}

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn(async () => jsonResponse({ persisted: true }));
  vi.stubGlobal('fetch', fetchMock);
  h.getSession.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('loading and normalizing', () => {
  it('loads valid entries, drops duplicates/invalid rows and fills legacy defaults', async () => {
    localStorage.setItem(
      LOGS_KEY,
      JSON.stringify([
        { date: '2026-06-15', fajr: true, updatedAt: '2026-06-15T10:00:00.000Z' },
        { date: '2026-06-15', dhuhr: true, updatedAt: '2026-06-15T11:00:00.000Z' },
        { date: 'not-a-date' },
        null,
        'garbage',
        42,
        { date: '2026-06-14' },
      ])
    );

    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.logs).toHaveLength(2);
    expect(result.current.logs.find((item) => item.date === '2026-06-15')).toMatchObject({
      id: 'local-2026-06-15',
      fajr: true,
      sunnah: 0,
      quranPages: 0,
      notes: '',
    });
    expect(result.current.logs.find((item) => item.date === '2026-06-14')?.updatedAt).toBeTruthy();

    expect(result.current.getRange(1)).toHaveLength(1);
    expect(result.current.getRange(10).map((item) => item.date)).toEqual(['2026-06-15', '2026-06-14']);
  });

  it('computes per-prayer counts and the current full-day streak', async () => {
    const first = entry('2026-06-14', { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true });
    const second = entry('2026-06-13', { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true });
    const third = entry('2026-06-12', { fajr: true });
    localStorage.setItem(LOGS_KEY, JSON.stringify([first, second, third]));

    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.getStats(30)).toEqual({
      total: 3,
      fajr: 3,
      dhuhr: 2,
      asr: 2,
      maghrib: 2,
      isha: 2,
      totalPrayed: 11,
      streak: 2,
    });
  });

  it('tolerates corrupt JSON in either storage key', async () => {
    localStorage.setItem(LOGS_KEY, '{broken');
    localStorage.setItem(DIRTY_KEY, 'also-broken');
    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.logs).toEqual([]);
  });
});

describe('anonymous editing', () => {
  it('toggles, upserts and persists locally without fetching', async () => {
    const date = todayKey();
    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.togglePrayer(date, 'fajr'));
    expect(result.current.logs).toHaveLength(1);
    expect(result.current.logs[0]).toMatchObject({ date, fajr: true, updatedAt: expect.any(String) });
    expect(JSON.parse(localStorage.getItem(LOGS_KEY)!)).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toContain(date);
    expect(result.current.getToday()?.fajr).toBe(true);

    act(() => result.current.togglePrayer(date, 'fajr'));
    expect(result.current.logs[0].fajr).toBe(false);

    act(() => result.current.upsert(date, { notes: 'Felt focused', sunnah: 2, quranPages: 4 }));
    expect(result.current.logs[0]).toMatchObject({ notes: 'Felt focused', sunnah: 2, quranPages: 4 });
    expect(localStorage.getItem(LOGS_KEY)).toContain('Felt focused');

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores invalid dates and unknown prayer names', async () => {
    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.togglePrayer('15/06/2026', 'fajr'));
    act(() => result.current.togglePrayer('2026-06-15', 'tahajjud' as never));
    act(() => result.current.upsert('not-a-date', { fajr: true }));

    expect(result.current.logs).toEqual([]);
    expect(localStorage.getItem(DIRTY_KEY)).toBeNull();
  });
});

describe('signed-in sync', () => {
  it('pulls, merges, uploads every dirty date and records the account', async () => {
    localStorage.setItem(LOGS_KEY, JSON.stringify([entry('2026-06-15', { fajr: true })]));
    localStorage.setItem(DIRTY_KEY, JSON.stringify(['2026-06-15']));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });

    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') return jsonResponse({ persisted: true });
      return jsonResponse([
        {
          date: '2026-06-14',
          fajr: true,
          dhuhr: false,
          asr: false,
          maghrib: false,
          isha: false,
          updatedAt: '2026-06-14T10:00:00.000Z',
        },
        {
          date: '2026-06-15',
          fajr: false,
          dhuhr: false,
          asr: false,
          maghrib: false,
          isha: false,
          updatedAt: '2026-06-15T09:00:00.000Z',
        },
      ]);
    });

    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(postCalls()).toHaveLength(1));

    expect(fetchMock.mock.calls[0][0]).toBe('/api/prayer-log');
    expect(fetchMock.mock.calls[0][1]).toEqual({ credentials: 'same-origin' });
    const body = JSON.parse(postCalls()[0][1].body);
    expect(body).toMatchObject({ date: '2026-06-15', fajr: true, sunnah: 0, quranPages: 0, notes: '' });

    expect(localStorage.getItem(USER_KEY)).toBe('user-1');
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toEqual([]);
    expect(result.current.logs.map((item) => item.date)).toEqual(['2026-06-15', '2026-06-14']);
    // The dirty local row beat the older server row.
    expect(result.current.logs[0].fajr).toBe(true);
  });

  it('keeps a date dirty when persistence is reported as unavailable', async () => {
    localStorage.setItem(LOGS_KEY, JSON.stringify([entry('2026-06-15')]));
    localStorage.setItem(DIRTY_KEY, JSON.stringify(['2026-06-15']));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });

    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') return jsonResponse({ persisted: false });
      return jsonResponse([]);
    });

    renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toContain('2026-06-15');
  });

  it('keeps a date dirty when the upload fails', async () => {
    localStorage.setItem(LOGS_KEY, JSON.stringify([entry('2026-06-15')]));
    localStorage.setItem(DIRTY_KEY, JSON.stringify(['2026-06-15']));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });

    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') return jsonResponse({}, { status: 500 });
      return jsonResponse([]);
    });

    renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(postCalls()).toHaveLength(1));
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toContain('2026-06-15');
  });

  it('leaves local data untouched when the pull fails or returns a non-array', async () => {
    localStorage.setItem(LOGS_KEY, JSON.stringify([entry('2026-06-15')]));
    localStorage.setItem(DIRTY_KEY, JSON.stringify(['2026-06-15']));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 503 }));

    const first = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(first.result.current.logs).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toContain('2026-06-15');
    first.unmount();

    fetchMock.mockReset().mockResolvedValueOnce(jsonResponse({ not: 'an array' }));
    renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toContain('2026-06-15');
  });

  it('clears the device copy when a different account signs in', async () => {
    localStorage.setItem(USER_KEY, 'old-user');
    localStorage.setItem(LOGS_KEY, JSON.stringify([entry('2026-06-15', { fajr: true })]));
    localStorage.setItem(DIRTY_KEY, JSON.stringify(['2026-06-15']));
    h.getSession.mockResolvedValue({ user: { id: 'new-user' } });
    fetchMock.mockResolvedValue(jsonResponse([]));

    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(localStorage.getItem(USER_KEY)).toBe('new-user'));
    await waitFor(() => expect(result.current.logs).toEqual([]));

    expect(localStorage.getItem(USER_KEY)).toBe('new-user');
    expect(JSON.parse(localStorage.getItem(LOGS_KEY)!)).toEqual([]);
    expect(JSON.parse(localStorage.getItem(DIRTY_KEY)!)).toEqual([]);
    expect(postCalls()).toHaveLength(0);
  });

  it('reconciles again after regaining connectivity (debounced)', async () => {
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    fetchMock.mockResolvedValue(jsonResponse([]));

    const { result } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    act(() => window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 3000 });
  });

  it('removes its window/document listeners on unmount', async () => {
    const removeWindow = vi.spyOn(window, 'removeEventListener');
    const removeDocument = vi.spyOn(document, 'removeEventListener');
    const { unmount } = renderHook(() => useLocalPrayerLog());
    await waitFor(() => expect(localStorage.getItem(LOGS_KEY)).toBeNull()); // mounted
    unmount();
    expect(removeWindow).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    removeWindow.mockRestore();
    removeDocument.mockRestore();
  });
});
