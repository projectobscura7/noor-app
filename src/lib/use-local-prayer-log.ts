'use client';

import { useState, useEffect, useCallback } from 'react';

interface PrayerLog {
  id: string;
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  sunnah: number;
  quranPages: number;
  notes: string;
}

const STORAGE_KEY = 'noor-prayer-logs';

function loadAll(): PrayerLog[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch { return []; }
}

function saveAll(logs: PrayerLog[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs));
}

/** Fetch prayer logs from server */
async function syncFromServer(): Promise<PrayerLog[]> {
  try {
    const res = await fetch('/api/prayer-log');
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data)) return [];
    return data.map((l: Partial<PrayerLog>) => ({
      id: l.id || 'server-' + l.date,
      date: l.date || '',
      fajr: !!l.fajr, dhuhr: !!l.dhuhr, asr: !!l.asr,
      maghrib: !!l.maghrib, isha: !!l.isha,
      sunnah: 0, quranPages: 0, notes: '',
    }));
  } catch {
    return [];
  }
}

/** Merge server logs into local — local wins on conflict, server fills gaps */
function mergeLogs(local: PrayerLog[], server: PrayerLog[]): PrayerLog[] {
  const localDates = new Set(local.map(l => l.date));
  const missing = server.filter(l => !localDates.has(l.date));
  return [...local, ...missing];
}

export function useLocalPrayerLog() {
  const [logs, setLogs] = useState<PrayerLog[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLogs(loadAll());
    setLoaded(true);
    // Sync with server (best effort, offline-first)
    syncFromServer().then(serverLogs => {
      if (serverLogs.length > 0) {
        setLogs(prev => {
          const merged = mergeLogs(prev, serverLogs);
          saveAll(merged);
          return merged;
        });
      }
    }).catch(() => {});
  }, []);

  // Push new logs to server when local state changes
  useEffect(() => {
    if (!loaded) return;
    const latest = logs[logs.length - 1];
    if (latest) {
      fetch('/api/prayer-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: latest.date,
          fajr: latest.fajr,
          dhuhr: latest.dhuhr,
          asr: latest.asr,
          maghrib: latest.maghrib,
          isha: latest.isha,
        }),
      }).catch(() => {}); // Offline — will sync next load
    }
  }, [logs, loaded]);

  const getToday = useCallback((): PrayerLog | null => {
    const today = new Date().toISOString().split('T')[0];
    return logs.find(l => l.date === today) || null;
  }, [logs]);

  const getRange = useCallback((days: number): PrayerLog[] => {
    return [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, days);
  }, [logs]);

  const getStats = useCallback((days: number) => {
    const recent = [...logs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, days);
    const stats = {
      total: recent.length,
      fajr: recent.filter(l => l.fajr).length,
      dhuhr: recent.filter(l => l.dhuhr).length,
      asr: recent.filter(l => l.asr).length,
      maghrib: recent.filter(l => l.maghrib).length,
      isha: recent.filter(l => l.isha).length,
      totalPrayed: 0,
      streak: 0,
    };
    stats.totalPrayed = stats.fajr + stats.dhuhr + stats.asr + stats.maghrib + stats.isha;

    for (const log of recent) {
      if (log.fajr && log.dhuhr && log.asr && log.maghrib && log.isha) stats.streak++;
      else break;
    }
    return stats;
  }, [logs]);

  const upsert = useCallback((date: string, data: Partial<PrayerLog>) => {
    setLogs(prev => {
      const idx = prev.findIndex(l => l.date === date);
      if (idx >= 0) {
        const updated = prev.map((l, i) => i === idx ? { ...l, ...data } : l);
        saveAll(updated);
        return updated;
      } else {
        const created: PrayerLog = {
          id: 'local-' + Date.now(),
          date,
          fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false,
          sunnah: 0, quranPages: 0, notes: '',
          ...data,
        };
        const updated = [...prev, created];
        saveAll(updated);
        return updated;
      }
    });
  }, []);

  const togglePrayer = useCallback((date: string, prayer: keyof PrayerLog) => {
    setLogs(prev => {
      const idx = prev.findIndex(l => l.date === date);
      if (idx >= 0) {
        const updated = prev.map((l, i) => i === idx ? { ...l, [prayer]: !l[prayer] } : l);
        saveAll(updated);
        return updated;
      } else {
        const created: PrayerLog = {
          id: 'local-' + Date.now(),
          date,
          fajr: false, dhuhr: false, asr: false, maghrib: false, isha: false,
          sunnah: 0, quranPages: 0, notes: '',
          [prayer]: true,
        };
        const updated = [...prev, created];
        saveAll(updated);
        return updated;
      }
    });
  }, []);

  return { logs, loaded, getToday, getRange, getStats, upsert, togglePrayer };
}
