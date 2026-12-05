'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { DhikrLanguage } from '@/lib/dhikr-config';
import type { DhikrLibraryResponse } from '@/lib/dhikr-content';

export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

export interface DhikrLibraryOptions {
  collection?: string | null;
  featured?: boolean;
}

export function useDhikrLibrary(
  query: string,
  language: DhikrLanguage | 'all',
  options: DhikrLibraryOptions = {}
) {
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const collection = options.collection ?? null;
  const featured = Boolean(options.featured);

  return useQuery({
    queryKey: ['dhikr-library', debouncedQuery, language, collection ?? 'all', featured],
    queryFn: async (): Promise<DhikrLibraryResponse> => {
      const params = new URLSearchParams();
      if (debouncedQuery) params.set('q', debouncedQuery);
      params.set('language', language);
      if (collection) params.set('collection', collection);
      if (featured) params.set('featured', '1');

      const response = await fetch(`/api/dhikr/library?${params.toString()}`, {
        cache: 'no-store',
      });
      if (!response.ok) {
        let message = 'Could not load Dhikr content';
        try {
          const body = (await response.json()) as { error?: string };
          if (body?.error) message = body.error;
        } catch {
          // keep the status message
        }
        throw new Error(message);
      }
      return (await response.json()) as DhikrLibraryResponse;
    },
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
}
