'use client';

import { useState, useEffect, useCallback } from 'react';
import { TAJWEED_RULE_LIST } from '@/lib/quran-types';
import type { TajweedRule } from '@/lib/quran-types';

interface UseTajweedRulesResult {
  rules: TajweedRule[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useTajweedRules(): UseTajweedRulesResult {
  const [rules, setRules] = useState<TajweedRule[]>(TAJWEED_RULE_LIST);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchRules = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/tajweed-rules', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      if (data.rules && data.rules.length > 0) {
        setRules(data.rules);
      }
      setError(null);
    } catch (err) {
      setError('Using fallback rules');
      setRules(TAJWEED_RULE_LIST);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRules();
  }, [fetchRules]);

  return { rules, loading, error, refetch: fetchRules };
}