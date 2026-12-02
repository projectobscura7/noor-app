// @vitest-environment jsdom
/**
 * useLocalDhikr — offline session log, per-account merge and upload.
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

const h = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock('next-auth/react', () => ({ getSession: h.getSession }));

import { useLocalDhikr } from '@/hooks/use-local-dhikr';

const SESSIONS_KEY = 'noor-dhikr-sessions';
const USER_KEY = 'noor-dhikr-sync-user';

let fetchMock: ReturnType<typeof vi.fn>;

function todayKey(): string {
  return new Date().toISOString().split('T')[0];
}

function session(clientId: string, patch: Record<string, unknown> = {}) {
  return {
    id: clientId,
    clientId,
    type: 'subhanallah',
    count: 33,
    target: 33,
    date: '2026-06-15',
    createdAt: '2026-06-15T10:00:00.000Z',
    synced: false,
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
  it('dedupes by clientId and recovers legacy ids and timestamps', async () => {
    localStorage.setItem(
      SESSIONS_KEY,
      JSON.stringify([
        session('dhikr-1700000000000abc', { synced: true, createdAt: undefined }),
        session('dhikr-1700000000000abc', { count: 99 }), // duplicate
        { type: 'alhamdulillah', date: '2026-06-14', count: '7', target: 0 },
        { type: 'evil', date: '2026-06-13', count: 0 },
        { type: 'evil', date: '2026-06-13', count: -2 },
        { date: '2026-06-12', count: 5 }, // no type
        null,
      ])
    );

    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.sessions).toHaveLength(2);
    const legacy = result.current.sessions.find((item) => item.clientId.startsWith('dhikr-'));
    expect(legacy).toMatchObject({
      clientId: 'dhikr-1700000000000abc',
      createdAt: new Date(1_700_000_000_000).toISOString(),
      synced: true,
      count: 33,
    });

    const coerced = result.current.sessions.find((item) => item.type === 'alhamdulillah');
    expect(coerced).toMatchObject({ count: 7, target: 1 });
    expect(coerced!.clientId).toMatch(/^local-2026-06-14-/);
  });

  it('tolerates corrupt storage', async () => {
    localStorage.setItem(SESSIONS_KEY, 'not-json');
    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.sessions).toEqual([]);
  });
});

describe('anonymous sessions', () => {
  it('clamps, persists and aggregates completed sessions', async () => {
    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(result.current.loaded).toBe(true));

    act(() => result.current.addSession('subhanallah', 0, 0));
    expect(result.current.sessions).toHaveLength(1);
    expect(result.current.sessions[0]).toMatchObject({
      type: 'subhanallah',
      count: 1,
      target: 1,
      date: todayKey(),
      synced: false,
    });
    expect(result.current.sessions[0].clientId).toMatch(/^dhikr-/);
    expect(result.current.getTodayTotal()).toBe(1);
    expect(result.current.getTodaySessions()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)).toHaveLength(1);

    act(() => result.current.addSession('alhamdulillah', 32.9, 33));
    expect(result.current.sessions[1]).toMatchObject({ count: 32, target: 33 });
    expect(result.current.getTodayTotal()).toBe(33);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('signed-in sync', () => {
  it('imports legacy server rows, uploads local-only sessions and marks them synced', async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session('local-1')]));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });

    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (init?.method === 'POST') return jsonResponse({ persisted: true });
      expect(url).toBe('/api/dhikr?sessions=1');
      return jsonResponse({
        sessions: [
          {
            id: 'srv-1',
            clientId: null,
            type: 'tasbeeh',
            count: 99,
            target: 99,
            date: '2026-06-14',
            createdAt: '2026-06-14T10:00:00.000Z',
          },
        ],
      });
    });

    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(postCalls()).toHaveLength(1));

    const body = JSON.parse(postCalls()[0][1].body);
    expect(body).toMatchObject({
      clientId: 'local-1',
      type: 'subhanallah',
      count: 33,
      target: 33,
      date: '2026-06-15',
    });

    await waitFor(() => {
      const stored = JSON.parse(localStorage.getItem(SESSIONS_KEY)!) as Array<{ clientId: string; synced: boolean }>;
      expect(stored.find((item) => item.clientId === 'local-1')?.synced).toBe(true);
      expect(stored.find((item) => item.clientId === 'server:srv-1')?.synced).toBe(true);
    });
    expect(localStorage.getItem(USER_KEY)).toBe('user-1');
    expect(result.current.sessions).toHaveLength(2);
  });

  it('keeps sessions unsynced when the server cannot persist them', async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session('local-1')]));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') return jsonResponse({ persisted: false });
      return jsonResponse({ sessions: [] });
    });

    renderHook(() => useLocalDhikr());
    await waitFor(() => expect(postCalls()).toHaveLength(1));

    const stored = JSON.parse(localStorage.getItem(SESSIONS_KEY)!) as Array<{ synced: boolean }>;
    expect(stored[0].synced).toBe(false);
  });

  it('keeps sessions unsynced when the upload fails', async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session('local-1')]));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    fetchMock.mockImplementation(async (_url, init) => {
      if (init?.method === 'POST') return jsonResponse({}, { status: 500 });
      return jsonResponse({ sessions: [] });
    });

    renderHook(() => useLocalDhikr());
    await waitFor(() => expect(postCalls()).toHaveLength(1));

    const stored = JSON.parse(localStorage.getItem(SESSIONS_KEY)!) as Array<{ synced: boolean }>;
    expect(stored[0].synced).toBe(false);
  });

  it('treats a failed or malformed pull as an empty remote set', async () => {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session('local-1')]));
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });

    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 503 }));
    const broken = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(broken.result.current.sessions).toHaveLength(1);
    broken.unmount();

    fetchMock.mockReset().mockResolvedValueOnce(jsonResponse({ sessions: 'nope' }));
    renderHook(() => useLocalDhikr());
    // A malformed pull still leaves the local session queued for upload.
    await waitFor(() =>
      expect(fetchMock.mock.calls.filter((call) => !call[1]?.method)).toHaveLength(1)
    );
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)).toHaveLength(1);
  });

  it('clears the device copy when a different account signs in', async () => {
    localStorage.setItem(USER_KEY, 'old-user');
    localStorage.setItem(SESSIONS_KEY, JSON.stringify([session('local-1')]));
    h.getSession.mockResolvedValue({ user: { id: 'new-user' } });
    fetchMock.mockResolvedValue(jsonResponse({ sessions: [] }));

    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(localStorage.getItem(USER_KEY)).toBe('new-user'));
    await waitFor(() => expect(result.current.sessions).toEqual([]));
    expect(JSON.parse(localStorage.getItem(SESSIONS_KEY)!)).toEqual([]);
    expect(postCalls()).toHaveLength(0);
  });

  it('reconciles after regaining connectivity (debounced)', async () => {
    h.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    fetchMock.mockResolvedValue(jsonResponse({ sessions: [] }));

    const { result } = renderHook(() => useLocalDhikr());
    await waitFor(() => expect(result.current.loaded).toBe(true));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    act(() => window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2), { timeout: 3000 });
  });

  it('removes its listeners on unmount', async () => {
    const removeWindow = vi.spyOn(window, 'removeEventListener');
    const removeDocument = vi.spyOn(document, 'removeEventListener');
    const { unmount } = renderHook(() => useLocalDhikr());
    unmount();
    expect(removeWindow).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeDocument).toHaveBeenCalledWith('visibilitychange', expect.any(Function));
    removeWindow.mockRestore();
    removeDocument.mockRestore();
  });
});
