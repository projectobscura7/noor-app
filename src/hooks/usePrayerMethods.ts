'use client';

import { useState, useEffect, useCallback } from 'react';
import { PRAYER_METHODS } from '@/lib/prayer-times';
import type { PrayerCalcMethod } from '@/lib/prayer-times';

interface UsePrayerMethodsResult {
  methods: PrayerCalcMethod[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function usePrayerMethods(): UsePrayerMethodsResult {
  const [methods, setMethods] = useState<PrayerCalcMethod[]>(PRAYER_METHODS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchMethods = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/prayer-methods', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      if (data.methods && data.methods.length > 0) {
        setMethods(data.methods);
      }
      setError(null);
    } catch (err) {
      setError('Using fallback methods');
      setMethods(PRAYER_METHODS);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMethods();
  }, [fetchMethods]);

  return { methods, loading, error, refetch: fetchMethods };
}