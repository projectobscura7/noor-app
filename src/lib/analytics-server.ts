import { db, isDbAvailable } from '@/lib/db';

/**
 * Server-side read of the admin `analytics_enabled` setting.
 *
 * Stored by `/api/admin/settings` as a `SiteContent` row
 * (`settings_analytics_enabled`). Cached briefly per process so the root
 * layout does not query the DB on every request. Anything uncertain (DB down,
 * missing row, bad value) resolves to false — analytics is opt-in.
 */
const TTL_MS = 60_000;
let cache: { value: boolean; at: number } | null = null;

export async function analyticsEnabled(): Promise<boolean> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.value;

  let value = false;
  try {
    if (await isDbAvailable()) {
      const row = await db.siteContent.findUnique({
        where: { key: 'settings_analytics_enabled' },
      });
      value = row?.value === true || row?.value === 'true';
    }
  } catch {
    value = false;
  }

  cache = { value, at: Date.now() };
  return value;
}
