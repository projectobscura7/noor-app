'use client';

/**
 * Offline-first dhikr sessions with authenticated, per-account sync.
 *
 * A completed session is written to localStorage immediately with a stable
 * `clientId`; for a signed-in user the hook pulls the account's sessions,
 * imports the missing ones and uploads local-only ones. The server upserts on
 * `clientId`, so a retried upload after a lost response cannot duplicate a
 * session. Anonymous visitors stay local; their first sign-in claims the device
 * copy by uploading it. A per-account marker clears the device copy when a
 * different account signs in.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { getSession } from 'next-auth/react';
import {
  mergeDhikrSessions,
  type DhikrSessionEntry,
  type RemoteDhikrSession,
} from '@/lib/dhikr-sync';

export type DhikrSession = DhikrSessionEntry;

const STORAGE_KEY = 'noor-dhikr-sessions';
const SYNC_USER_KEY = 'noor-dhikr-sync-user';
const SYNC_DEBOUNCE_MS = 1500;

function normalizeSession(value: unknown): DhikrSessionEntry | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<Record<keyof DhikrSessionEntry, unknown>>;
  if (typeof raw.type !== 'string' || typeof raw.date !== 'string') return null;
  const count = Number(raw.count);
  if (!Number.isFinite(count) || count < 1) return null;

  const clientId =
    typeof raw.clientId === 'string' && raw.clientId
      ? raw.clientId
      : typeof raw.id === 'string' && raw.id
        ? raw.id
        : `local-${raw.date}-${Math.random().toString(36).slice(2, 8)}`;

  // Legacy ids were `dhikr-<millis>`; recover the completion time for sorting.
  const legacyTime = /^dhikr-(\d+)/.exec(clientId);
  const createdAt =
    typeof raw.createdAt === 'string' && Number.isFinite(Date.parse(raw.createdAt))
      ? raw.createdAt
      : legacyTime
        ? new Date(Number(legacyTime[1])).toISOString()
        : new Date().toISOString();

  return {
    id: clientId,
    clientId,
    type: raw.type,
    count: Math.floor(count),
    target:
      typeof raw.target === 'number' && Number.isFinite(raw.target)
        ? Math.max(1, Math.floor(raw.target))
        : 33,
    date: raw.date,
    createdAt,
    synced: raw.synced === true,
  };
}

function loadAll(): DhikrSessionEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const sessions: DhikrSessionEntry[] = [];
    for (const value of parsed) {
      const entry = normalizeSession(value);
      if (!entry || seen.has(entry.clientId)) continue;
      seen.add(entry.clientId);
      sessions.push(entry);
    }
    return sessions;
  } catch {
    return [];
  }
}

function saveAll(sessions: DhikrSessionEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    // Private mode / quota: the in-memory copy still works this session.
  }
}

function readSyncUser(): string | null {
  try {
    return localStorage.getItem(SYNC_USER_KEY);
  } catch {
    return null;
  }
}

function writeSyncUser(userId: string): void {
  try {
    localStorage.setItem(SYNC_USER_KEY, userId);
  } catch {
    // Storage can be unavailable; sync still works this session.
  }
}

export function useLocalDhikr() {
  const [sessions, setSessions] = useState<DhikrSessionEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  const sessionsRef = useRef<DhikrSessionEntry[]>([]);
  const userIdRef = useRef<string | null>(null);
  const runningRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((next: DhikrSessionEntry[]) => {
    sessionsRef.current = next;
    saveAll(next);
    setSessions(next);
  }, []);

  /** Pull, merge and upload local-only sessions. Safe to call repeatedly. */
  const reconcile = useCallback(async () => {
    if (runningRef.current || !userIdRef.current) return;
    runningRef.current = true;
    try {
      const response = await fetch('/api/dhikr?sessions=1', { credentials: 'same-origin' });
      if (!response.ok) return;
      const body = (await response.json().catch(() => null)) as {
        sessions?: RemoteDhikrSession[];
      } | null;
      const remote = Array.isArray(body?.sessions) ? body.sessions : [];

      const merged = mergeDhikrSessions(sessionsRef.current, remote);
      commit(merged.sessions);

      // Sequential writes stay under the 60/min route limit and let a failure
      // leave the rest unsynced for the next retry.
      for (const entry of merged.toUpload) {
        const saved = await fetch('/api/dhikr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            clientId: entry.clientId,
            type: entry.type,
            count: entry.count,
            target: entry.target,
            date: entry.date,
          }),
        });
        if (!saved.ok) break;
        const payload = (await saved.json().catch(() => null)) as { persisted?: boolean } | null;
        if (payload?.persisted === false) break; // DB unavailable — retry later.
        commit(
          sessionsRef.current.map((item) =>
            item.clientId === entry.clientId ? { ...item, synced: true } : item
          )
        );
      }
    } catch {
      // Offline or a server hiccup: unsynced entries stay in localStorage.
    } finally {
      runningRef.current = false;
    }
  }, [commit]);

  const scheduleSync = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void reconcile(), SYNC_DEBOUNCE_MS);
  }, [reconcile]);

  useEffect(() => {
    sessionsRef.current = loadAll();
    setSessions(sessionsRef.current);
    setLoaded(true);

    let cancelled = false;
    const onOnline = () => scheduleSync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') scheduleSync();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);

    void (async () => {
      try {
        const session = await getSession();
        const userId = (session?.user as { id?: string } | undefined)?.id;
        if (!userId || cancelled) return;

        // Never upload another account's sessions into this account.
        const deviceUser = readSyncUser();
        if (deviceUser && deviceUser !== userId) commit([]);
        writeSyncUser(userId);
        userIdRef.current = userId;
        await reconcile();
      } catch {
        // No session endpoint (offline) — stay local.
      }
    })();

    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
      userIdRef.current = null;
    };
  }, [commit, reconcile, scheduleSync]);

  const addSession = useCallback(
    (type: string, count: number, target: number) => {
      const date = new Date().toISOString().split('T')[0];
      const clientId = `dhikr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const session: DhikrSessionEntry = {
        id: clientId,
        clientId,
        type,
        count: Math.max(1, Math.floor(count)),
        target: Math.max(1, Math.floor(target)),
        date,
        createdAt: new Date().toISOString(),
        synced: false,
      };
      commit([...sessionsRef.current, session]);
      scheduleSync();
    },
    [commit, scheduleSync]
  );

  const getTodayTotal = useCallback((): number => {
    const today = new Date().toISOString().split('T')[0];
    return sessions
      .filter((session) => session.date === today)
      .reduce((sum, session) => sum + session.count, 0);
  }, [sessions]);

  const getTodaySessions = useCallback((): DhikrSessionEntry[] => {
    const today = new Date().toISOString().split('T')[0];
    return sessions.filter((session) => session.date === today);
  }, [sessions]);

  return { sessions, loaded, getTodayTotal, getTodaySessions, addSession };
}
