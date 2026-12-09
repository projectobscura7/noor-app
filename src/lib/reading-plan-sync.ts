/**
 * Cross-device merge for the reading plan.
 *
 * The local Zustand store stays the offline source of truth. On sign-in the
 * hook pulls the account's row, merges it with the local plan and pushes the
 * result when the server is missing or stale. The rules:
 *
 *  - different `startedAt` → the newer plan supersedes the older one;
 *  - same `startedAt` (same plan instance) → union the completed days, keep
 *    the latest `updatedAt`, and never un-end a plan that either side ended;
 *  - missing on one side → copy the other side over.
 */
import type { ActiveReadingPlan } from '@/data/reading-plans';

export interface SyncedReadingPlan {
  planDays: number;
  startedAt: string;
  updatedAt: string;
  endedAt: string | null;
  completedDays: number[];
}

export function toSyncedPlan(
  plan: ActiveReadingPlan | null | undefined
): SyncedReadingPlan | null {
  if (!plan) return null;
  return {
    planDays: plan.planDays,
    startedAt: plan.startedAt,
    updatedAt: plan.updatedAt,
    endedAt: plan.endedAt ?? null,
    completedDays: [...plan.completedDays].sort((a, b) => a - b),
  };
}

export function fromSyncedPlan(plan: SyncedReadingPlan): ActiveReadingPlan {
  return {
    planDays: plan.planDays,
    startedAt: plan.startedAt,
    updatedAt: plan.updatedAt,
    ...(plan.endedAt ? { endedAt: plan.endedAt } : {}),
    completedDays: [...plan.completedDays].sort((a, b) => a - b),
  };
}

export interface ReadingPlanMergeResult {
  /** Merged plan (null only when both sides are empty). */
  plan: SyncedReadingPlan | null;
  /** PUT the merged plan to the server. */
  push: boolean;
  /** Replace the local store with the merged plan. */
  applyLocally: boolean;
}

function laterDate(a: string | null, b: string | null): string | null {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
}

function samePlan(a: SyncedReadingPlan | null, b: SyncedReadingPlan | null): boolean {
  if (!a || !b) return a === b;
  return (
    a.planDays === b.planDays &&
    a.startedAt === b.startedAt &&
    a.updatedAt === b.updatedAt &&
    (a.endedAt ?? null) === (b.endedAt ?? null) &&
    a.completedDays.length === b.completedDays.length &&
    a.completedDays.every((day, index) => day === b.completedDays[index])
  );
}

export function mergeReadingPlans(
  local: SyncedReadingPlan | null,
  remote: SyncedReadingPlan | null
): ReadingPlanMergeResult {
  if (!local && !remote) return { plan: null, push: false, applyLocally: false };
  if (!local) return { plan: remote, push: false, applyLocally: true };
  if (!remote) return { plan: local, push: true, applyLocally: false };

  if (local.startedAt !== remote.startedAt) {
    const localWins = Date.parse(local.startedAt) > Date.parse(remote.startedAt);
    return localWins
      ? { plan: local, push: true, applyLocally: false }
      : { plan: remote, push: false, applyLocally: true };
  }

  const completedDays = [...new Set([...local.completedDays, ...remote.completedDays])]
    .filter((day) => Number.isInteger(day) && day >= 1 && day <= remote.planDays)
    .sort((a, b) => a - b);
  const plan: SyncedReadingPlan = {
    planDays: remote.planDays,
    startedAt: remote.startedAt,
    updatedAt: laterDate(local.updatedAt, remote.updatedAt) ?? remote.updatedAt,
    endedAt: laterDate(local.endedAt, remote.endedAt),
    completedDays,
  };

  return {
    plan,
    push: !samePlan(plan, remote),
    applyLocally: !samePlan(plan, local),
  };
}
