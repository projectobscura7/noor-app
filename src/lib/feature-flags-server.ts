/**
 * Server-side feature-flag resolution (database over database defaults).
 *
 * Flags are read at most once per 30 seconds per process to keep kill
 * switches cheap on hot paths (push dispatch runs every few minutes; the
 * public endpoint is polled by the app shell). Admin writes clear the cache
 * immediately for the writing process; other instances converge within TTL.
 */
import { db } from '@/lib/db';
import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  type FeatureFlagKey,
  type FeatureFlagValues,
} from '@/lib/feature-flags';

const CACHE_TTL_MS = 30_000;

let cached: { expiresAt: number; values: FeatureFlagValues } | null = null;

export interface GetFeatureFlagsOptions {
  /** Fixed clock for tests. */
  now?: number;
}

export async function getFeatureFlags(
  options: GetFeatureFlagsOptions = {}
): Promise<FeatureFlagValues> {
  const now = options.now ?? Date.now();
  if (cached && cached.expiresAt > now) return cached.values;

  const values: FeatureFlagValues = { ...DEFAULT_FEATURE_FLAGS };
  try {
    const rows = await db.featureFlag.findMany();
    for (const row of rows) {
      if (FEATURE_FLAG_KEYS.includes(row.key as FeatureFlagKey)) {
        values[row.key as FeatureFlagKey] = row.enabled;
      }
    }
  } catch {
    // A flag-store outage must not take features down: use the defaults.
  }

  cached = { expiresAt: now + CACHE_TTL_MS, values };
  return values;
}

export async function isFeatureEnabled(key: FeatureFlagKey): Promise<boolean> {
  return (await getFeatureFlags())[key];
}

/** Called after an admin write so the next read reflects it immediately. */
export function clearFeatureFlagCache(): void {
  cached = null;
}
