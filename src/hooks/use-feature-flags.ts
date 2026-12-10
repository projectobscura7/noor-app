'use client';

/**
 * Client-side resolved feature flags.
 *
 * Defaults to the shipped values until `/api/features` answers, so a failed
 * request cannot hide a feature; the server enforces the same flags on the
 * sensitive paths (push dispatch, reading-plan sync).
 */
import { useQuery } from '@tanstack/react-query';
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagValues,
} from '@/lib/feature-flags';

async function fetchFlags(): Promise<FeatureFlagValues> {
  const res = await fetch('/api/features', { cache: 'no-store' });
  if (!res.ok) throw new Error(`Feature flags unavailable (${res.status})`);
  const body = (await res.json()) as { flags?: Partial<FeatureFlagValues> };
  return { ...DEFAULT_FEATURE_FLAGS, ...(body.flags ?? {}) };
}

export function useFeatureFlags(): FeatureFlagValues {
  const { data } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: fetchFlags,
    staleTime: 5 * 60_000,
    retry: 1,
  });

  return { ...DEFAULT_FEATURE_FLAGS, ...(data ?? {}) };
}
