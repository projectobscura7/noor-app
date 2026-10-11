'use client';

import { useState, useEffect, useCallback } from 'react';
import { reciters as staticReciters } from '@/data/surahs';
import type { Reciter } from '@/lib/quran-types';

interface UseRecitersResult {
  reciters: Reciter[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useReciters(): UseRecitersResult {
  const [reciters, setReciters] = useState<Reciter[]>(staticReciters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReciters = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/reciters', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      if (data.reciters && data.reciters.length > 0) {
        setReciters(data.reciters);
      }
      setError(null);
    } catch (err) {
      setError('Using fallback reciters');
      setReciters(staticReciters);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReciters();
  }, [fetchReciters]);

  return { reciters, loading, error, refetch: fetchReciters };
}