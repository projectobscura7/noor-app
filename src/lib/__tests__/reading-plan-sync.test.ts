import { describe, expect, it } from 'vitest';
import {
  fromSyncedPlan,
  mergeReadingPlans,
  toSyncedPlan,
  type SyncedReadingPlan,
} from '@/lib/reading-plan-sync';

function plan(overrides: Partial<SyncedReadingPlan> = {}): SyncedReadingPlan {
  return {
    planDays: 30,
    startedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    endedAt: null,
    completedDays: [],
    ...overrides,
  };
}

describe('toSyncedPlan / fromSyncedPlan', () => {
  it('round-trips a plan and normalizes the optional end date', () => {
    const local = {
      planDays: 60,
      startedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      completedDays: [3, 1],
    };

    const synced = toSyncedPlan(local);
    expect(synced).toEqual({
      planDays: 60,
      startedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      endedAt: null,
      completedDays: [1, 3],
    });

    expect(fromSyncedPlan(synced!)).toEqual({
      planDays: 60,
      startedAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-02T00:00:00.000Z',
      completedDays: [1, 3],
    });

    const ended = toSyncedPlan({
      ...local,
      endedAt: '2026-12-03T00:00:00.000Z',
    });
    expect(ended?.endedAt).toBe('2026-12-03T00:00:00.000Z');
    expect(fromSyncedPlan(ended!).endedAt).toBe('2026-12-03T00:00:00.000Z');
  });

  it('returns null for an empty plan', () => {
    expect(toSyncedPlan(null)).toBeNull();
    expect(toSyncedPlan(undefined)).toBeNull();
  });
});

describe('mergeReadingPlans', () => {
  it('does nothing when both sides are empty', () => {
    expect(mergeReadingPlans(null, null)).toEqual({
      plan: null,
      push: false,
      applyLocally: false,
    });
  });

  it('pulls a server plan onto a fresh device', () => {
    const remote = plan({ completedDays: [1, 2] });
    const result = mergeReadingPlans(null, remote);

    expect(result.plan).toEqual(remote);
    expect(result.applyLocally).toBe(true);
    expect(result.push).toBe(false);
  });

  it('uploads a local plan when the server has none', () => {
    const local = plan({ completedDays: [1] });
    const result = mergeReadingPlans(local, null);

    expect(result.plan).toEqual(local);
    expect(result.push).toBe(true);
    expect(result.applyLocally).toBe(false);
  });

  it('does nothing when both sides already agree', () => {
    const same = plan({ completedDays: [1, 2] });
    expect(mergeReadingPlans(same, same)).toEqual({
      plan: same,
      push: false,
      applyLocally: false,
    });
  });

  it('unions completed days for the same plan instance', () => {
    const local = plan({
      completedDays: [1, 2],
      updatedAt: '2026-12-02T00:00:00.000Z',
    });
    const remote = plan({
      completedDays: [1, 3],
      updatedAt: '2026-12-03T00:00:00.000Z',
    });

    const result = mergeReadingPlans(local, remote);
    expect(result.plan?.completedDays).toEqual([1, 2, 3]);
    expect(result.plan?.updatedAt).toBe('2026-12-03T00:00:00.000Z');
    expect(result.applyLocally).toBe(true);
    expect(result.push).toBe(true);
  });

  it('keeps a locally completed day when only the server changed', () => {
    const local = plan({
      completedDays: [1, 2],
      updatedAt: '2026-12-02T00:00:00.000Z',
    });
    const remote = plan({
      completedDays: [1],
      updatedAt: '2026-12-01T00:00:00.000Z',
    });

    const result = mergeReadingPlans(local, remote);
    expect(result.plan?.completedDays).toEqual([1, 2]);
    expect(result.push).toBe(true);
    expect(result.applyLocally).toBe(false);
  });

  it('never un-ends a plan that either side ended', () => {
    const local = plan({
      endedAt: '2026-12-04T00:00:00.000Z',
      updatedAt: '2026-12-04T00:00:00.000Z',
      completedDays: [1],
    });
    const remote = plan({ completedDays: [1] });

    const result = mergeReadingPlans(local, remote);
    expect(result.plan?.endedAt).toBe('2026-12-04T00:00:00.000Z');
    expect(result.push).toBe(true);
    // The merged value equals the local one; only the server needs updating.
    expect(result.applyLocally).toBe(false);
  });

  it('lets a newly started plan supersede the old one', () => {
    const local = plan({
      startedAt: '2026-12-05T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
      planDays: 60,
    });
    const remote = plan({ startedAt: '2026-12-01T00:00:00.000Z' });

    expect(mergeReadingPlans(local, remote)).toMatchObject({
      plan: { planDays: 60, startedAt: '2026-12-05T00:00:00.000Z' },
      push: true,
      applyLocally: false,
    });
  });

  it('pulls a newer server-started plan over the local one', () => {
    const local = plan({ startedAt: '2026-12-01T00:00:00.000Z' });
    const remote = plan({
      startedAt: '2026-12-06T00:00:00.000Z',
      planDays: 90,
    });

    expect(mergeReadingPlans(local, remote)).toMatchObject({
      plan: { planDays: 90, startedAt: '2026-12-06T00:00:00.000Z' },
      push: false,
      applyLocally: true,
    });
  });

  it('drops completed days outside the plan length when unioning', () => {
    const local = plan({ completedDays: [1, 40] });
    const remote = plan({ completedDays: [2] });

    expect(mergeReadingPlans(local, remote).plan?.completedDays).toEqual([1, 2]);
  });
});
