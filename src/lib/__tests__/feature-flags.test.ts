import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(async () => [] as unknown[]),
}));

vi.mock('@/lib/db', () => ({
  db: { featureFlag: { findMany: mocks.findMany } },
}));

import { DEFAULT_FEATURE_FLAGS } from '@/lib/feature-flags';
import {
  clearFeatureFlagCache,
  getFeatureFlags,
  isFeatureEnabled,
} from '@/lib/feature-flags-server';

beforeEach(() => {
  clearFeatureFlagCache();
  mocks.findMany.mockReset().mockResolvedValue([]);
});

describe('getFeatureFlags', () => {
  it('returns the shipped defaults when no rows exist', async () => {
    await expect(getFeatureFlags()).resolves.toEqual(DEFAULT_FEATURE_FLAGS);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });

  it('applies stored overrides and ignores unknown keys', async () => {
    mocks.findMany.mockResolvedValue([
      { key: 'reading_plans', enabled: false },
      { key: 'push_reminders', enabled: true },
      { key: 'retired_flag', enabled: false },
    ]);

    const flags = await getFeatureFlags();
    expect(flags.reading_plans).toBe(false);
    expect(flags.push_reminders).toBe(true);
    expect('retired_flag' in flags).toBe(false);
  });

  it('falls back to the defaults when the flag store fails', async () => {
    mocks.findMany.mockRejectedValue(new Error('db down'));
    await expect(getFeatureFlags()).resolves.toEqual(DEFAULT_FEATURE_FLAGS);
  });

  it('caches for 30 seconds and refetches after the TTL', async () => {
    await getFeatureFlags({ now: 1_000 });
    await getFeatureFlags({ now: 1_000 + 29_000 });
    expect(mocks.findMany).toHaveBeenCalledTimes(1);

    await getFeatureFlags({ now: 1_000 + 30_001 });
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
  });

  it('refetches immediately after an admin write clears the cache', async () => {
    await getFeatureFlags({ now: 1_000 });
    clearFeatureFlagCache();
    await getFeatureFlags({ now: 1_001 });
    expect(mocks.findMany).toHaveBeenCalledTimes(2);
  });

  it('exposes a boolean lookup helper', async () => {
    mocks.findMany.mockResolvedValue([{ key: 'push_reminders', enabled: false }]);
    await expect(isFeatureEnabled('push_reminders')).resolves.toBe(false);
    await expect(isFeatureEnabled('reading_plans')).resolves.toBe(true);
  });
});
