'use client';

/**
 * Account sync for the reading plan.
 *
 * Signed-out visitors keep the plan local (the store is the offline source of
 * truth). On sign-in this hook pulls the account's plan, merges it with the
 * local one (see `mergeReadingPlans`), applies the merged value locally and
 * pushes it when the server is missing or stale. After that, plan changes are
 * debounced and PUT to the server; a failed upload is retried by the next
 * change, since local state stays authoritative.
 */

import { useEffect } from 'react';
import { useSession } from 'next-auth/react';
import { useQuranStore } from '@/stores/useQuranStore';
import {
  fromSyncedPlan,
  mergeReadingPlans,
  toSyncedPlan,
  type SyncedReadingPlan,
} from '@/lib/reading-plan-sync';

const DEBOUNCE_MS = 800;

function serialize(plan: SyncedReadingPlan | null): string {
  return JSON.stringify(plan);
}

export function useReadingPlanSync(): void {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ?? null;

  useEffect(() => {
    if (status !== 'authenticated' || !userId) return;

    let cancelled = false;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    // Last value the server accepted (or already had). The subscription only
    // uploads when the store moves away from it.
    let syncedValue: string | null = null;

    const putPlan = async (plan: SyncedReadingPlan): Promise<boolean> => {
      try {
        const res = await fetch('/api/reading-plan', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(plan),
        });
        return res.ok;
      } catch {
        return false;
      }
    };

    void (async () => {
      try {
        const res = await fetch('/api/reading-plan', { cache: 'no-store' });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { plan: SyncedReadingPlan | null };

        const local = toSyncedPlan(useQuranStore.getState().readingPlan);
        const merged = mergeReadingPlans(local, data.plan);

        // Record the merged value before applying it so the store subscription
        // does not mistake the pull for a user edit.
        syncedValue = serialize(merged.plan);

        if (merged.applyLocally) {
          useQuranStore
            .getState()
            .setReadingPlan(merged.plan ? fromSyncedPlan(merged.plan) : null);
        }

        if (merged.push && merged.plan) {
          await putPlan(merged.plan);
        }
      } catch {
        // Offline: keep the local plan; the next change retries.
      }
    })();

    const unsubscribe = useQuranStore.subscribe((state) => {
      const plan = toSyncedPlan(state.readingPlan);
      const value = serialize(plan);
      if (value === syncedValue) return;

      if (debounce) clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (!plan || cancelled) return;
        const uploading = value;
        void putPlan(plan).then((ok) => {
          if (ok && !cancelled) syncedValue = uploading;
        });
      }, DEBOUNCE_MS);
    });

    return () => {
      cancelled = true;
      if (debounce) clearTimeout(debounce);
      unsubscribe();
    };
  }, [status, userId]);
}
