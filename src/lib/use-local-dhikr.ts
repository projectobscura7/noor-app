'use client';

import { useState, useEffect, useCallback } from 'react';

interface DhikrSession {
  id: string;
  type: string;
  count: number;
  target: number;
  date: string;
}

const STORAGE_KEY = 'noor-dhikr-sessions';

function loadAll(): DhikrSession[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
  catch { return []; }
}

function saveAll(sessions: DhikrSession[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

export function useLocalDhikr() {
  const [sessions, setSessions] = useState<DhikrSession[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setSessions(loadAll());
    setLoaded(true);
  }, []);

  const getTodayTotal = useCallback((): number => {
    const today = new Date().toISOString().split('T')[0];
    return sessions.filter(s => s.date === today).reduce((sum, s) => sum + s.count, 0);
  }, [sessions]);

  const getTodaySessions = useCallback((): DhikrSession[] => {
    const today = new Date().toISOString().split('T')[0];
    return sessions.filter(s => s.date === today);
  }, [sessions]);

  const addSession = useCallback((type: string, count: number, target: number) => {
    const date = new Date().toISOString().split('T')[0];
    const session: DhikrSession = {
      id: 'dhikr-' + Date.now(),
      type,
      count,
      target,
      date,
    };
    setSessions(prev => {
      const updated = [...prev, session];
      saveAll(updated);
      return updated;
    });
  }, []);

  return { sessions, loaded, getTodayTotal, getTodaySessions, addSession };
}
