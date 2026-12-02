'use client';

/**
 * Offline-first prayer log with authenticated, per-account sync.
 *
 * Local storage is the offline source of truth. For a signed-in user the hook:
 *  1. pulls the account's rows and merges them by date (newest wins, unless
 *     the local row was changed on this device since the last sync);
 *  2. uploads every dirty date — not just the last array element — so toggles
 *     for older days survive an offline period;
 *  3. clears the device copy when a different account signs in, so one
 *     account's logs can never be uploaded into another account.
 *
 * Anonymous visitors stay local; their first sign-in claims the device copy by
 * uploading it to the new account.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { getSession } from 'next-auth/react';
import {
  mergePrayerLogs,
  PRAYER_LOG_PRAYERS,
  type PrayerLogEntry,
  type PrayerName,
  type RemotePrayerLog,
} from '@/lib/prayer-log-sync';

export type PrayerLog = PrayerLogEntry;

const STORAGE_KEY = 'noor-prayer-logs';
const DIRTY_KEY = 'noor-prayer-log-dirty';
const SYNC_USER_KEY = 'noor-prayer-log-sync-user';
const SYNC_DEBOUNCE_MS = 1500;

function normalizeEntry(value: unknown): PrayerLogEntry | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<Record<keyof PrayerLogEntry, unknown>>;
  if (typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) return null;
  // Entries written before the sync work have no timestamp. Treat them as
  // fresh so the offline copy wins over an older server row.
  return {
    id: typeof raw.id === 'string' ? raw.id : `local-${raw.date}`,
    date: raw.date,
    fajr: !!raw.fajr,
    dhuhr: !!raw.dhuhr,
    asr: !!raw.asr,
    maghrib: !!raw.maghrib,
    isha: !!raw.isha,
    sunnah: typeof raw.sunnah === 'number' ? raw.sunnah : 0,
    quranPages: typeof raw.quranPages === 'number' ? raw.quranPages : 0,
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    updatedAt:
      typeof raw.updatedAt === 'string' && Number.isFinite(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

function loadLogs(): PrayerLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const logs: PrayerLogEntry[] = [];
    for (const value of parsed) {
      const entry = normalizeEntry(value);
      if (!entry || seen.has(entry.date)) continue;
      seen.add(entry.date);
      logs.push(entry);
    }
    return logs;
  } catch {
    return [];
  }
}

function saveLogs(logs: PrayerLogEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
  } catch {
    // Private mode / quota: the in-memory copy still works this session.
  }
}

function loadDirty(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DIRTY_KEY) || '[]');
    return new Set(
      Array.isArray(parsed) ? parsed.filter((date): date is string => typeof date === 'string') : []
    );
  } catch {
    return new Set();
  }
}

function saveDirty(dates: ReadonlySet<string>): void {
  try {
    localStorage.setItem(DIRTY_KEY, JSON.stringify([...dates]));
  } catch {
    // Best effort; the in-memory set retries this session.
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

export function useLocalPrayerLog() {
  const [logs, setLogs] = useState<PrayerLogEntry[]>([]);
  const [loaded, setLoaded] = useState(false);

  const logsRef = useRef<PrayerLogEntry[]>([]);
  const dirtyRef = useRef<Set<string>>(new Set());
  const userIdRef = useRef<string | null>(null);
  const runningRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const commit = useCallback((next: PrayerLogEntry[]) => {
    logsRef.current = next;
    saveLogs(next);
    setLogs(next);
  }, []);

  /** Pull, merge and push every dirty date. Safe to call repeatedly. */
  const reconcile = useCallback(async () => {
    if (runningRef.current || !userIdRef.current) return;
    runningRef.current = true;
    try {
      const response = await fetch('/api/prayer-log', { credentials: 'same-origin' });
      if (!response.ok) return;
      const remote: unknown = await response.json();
      if (!Array.isArray(remote)) return;

      const merged = mergePrayerLogs(
        logsRef.current,
        remote as RemotePrayerLog[],
        dirtyRef.current
      );
      for (const date of merged.toUpload) dirtyRef.current.add(date);
      saveDirty(dirtyRef.current);
      commit(merged.logs);

      // Sequential writes keep the 30/min route limit from rejecting a burst
      // and let a failure leave the remaining dates queued for the next retry.
      for (const date of [...dirtyRef.current].sort()) {
        const entry = logsRef.current.find((item) => item.date === date);
        if (!entry) {
          dirtyRef.current.delete(date);
          continue;
        }
        const sentUpdatedAt = entry.updatedAt;
        const saved = await fetch('/api/prayer-log', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({
            date: entry.date,
            fajr: entry.fajr,
            dhuhr: entry.dhuhr,
            asr: entry.asr,
            maghrib: entry.maghrib,
            isha: entry.isha,
            sunnah: entry.sunnah,
            quranPages: entry.quranPages,
            notes: entry.notes,
          }),
        });
        if (!saved.ok) break;
        const body = (await saved.json().catch(() => null)) as { persisted?: boolean } | null;
        if (body?.persisted === false) break; // DB unavailable — retry later.
        // A toggle during the request re-dirties the date; keep it queued.
        const current = logsRef.current.find((item) => item.date === date);
        if (!current || current.updatedAt === sentUpdatedAt) dirtyRef.current.delete(date);
      }
      saveDirty(dirtyRef.current);
    } catch {
      // Offline or a server hiccup: the dirty queue survives in localStorage.
    } finally {
      runningRef.current = false;
    }
  }, [commit]);

  const scheduleSync = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void reconcile(), SYNC_DEBOUNCE_MS);
  }, [reconcile]);

  useEffect(() => {
    logsRef.current = loadLogs();
    dirtyRef.current = loadDirty();
    setLogs(logsRef.current);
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

        // Never upload another account's local logs into this account.
        const deviceUser = readSyncUser();
        if (deviceUser && deviceUser !== userId) {
          dirtyRef.current = new Set();
          saveDirty(dirtyRef.current);
          commit([]);
        }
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

  const updateEntry = useCallback(
    (date: string, patch: Partial<PrayerLogEntry>) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
      const now = new Date().toISOString();
      const existing = logsRef.current.find((entry) => entry.date === date);
      const nextEntry: PrayerLogEntry = existing
        ? { ...existing, ...patch, date, updatedAt: now }
        : {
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
            ...patch,
            updatedAt: now,
          };
      commit(
        existing
          ? logsRef.current.map((entry) => (entry.date === date ? nextEntry : entry))
          : [...logsRef.current, nextEntry]
      );
      dirtyRef.current.add(date);
      saveDirty(dirtyRef.current);
      scheduleSync();
    },
    [commit, scheduleSync]
  );

  const upsert = useCallback(
    (date: string, data: Partial<PrayerLogEntry>) => updateEntry(date, data),
    [updateEntry]
  );

  const togglePrayer = useCallback(
    (date: string, prayer: PrayerName) => {
      if (!PRAYER_LOG_PRAYERS.includes(prayer)) return;
      const current = logsRef.current.find((entry) => entry.date === date);
      updateEntry(date, { [prayer]: current ? !current[prayer] : true });
    },
    [updateEntry]
  );

  const getToday = useCallback((): PrayerLogEntry | null => {
    const today = new Date().toISOString().split('T')[0];
    return logs.find((entry) => entry.date === today) || null;
  }, [logs]);

  const getRange = useCallback(
    (days: number): PrayerLogEntry[] => {
      return [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, days);
    },
    [logs]
  );

  const getStats = useCallback(
    (days: number) => {
      const recent = [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, days);
      const stats = {
        total: recent.length,
        fajr: recent.filter((entry) => entry.fajr).length,
        dhuhr: recent.filter((entry) => entry.dhuhr).length,
        asr: recent.filter((entry) => entry.asr).length,
        maghrib: recent.filter((entry) => entry.maghrib).length,
        isha: recent.filter((entry) => entry.isha).length,
        totalPrayed: 0,
        streak: 0,
      };
      stats.totalPrayed = stats.fajr + stats.dhuhr + stats.asr + stats.maghrib + stats.isha;

      for (const entry of recent) {
        if (entry.fajr && entry.dhuhr && entry.asr && entry.maghrib && entry.isha) stats.streak++;
        else break;
      }
      return stats;
    },
    [logs]
  );

  return { logs, loaded, getToday, getRange, getStats, upsert, togglePrayer };
}
