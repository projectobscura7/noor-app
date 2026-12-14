import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-helpers';
import { analyticsConfig } from '@/lib/analytics-config';
import { NO_STORE } from '@/lib/cache-headers';
import { getDb, isDbAvailable } from '@/lib/db';

export const maxDuration = 30;

/**
 * F005: the dashboard previously served hardcoded invented numbers as real
 * traffic. There is no event-ingestion pipeline yet, so return REAL aggregate
 * signals from the database (accounts, engagement rows, feedback) and
 * explicitly mark the summary as `source: 'limited'` — the UI must not
 * present these numbers as page-view analytics.
 */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let totalUsers = 0;
  let signupsLast7d = 0;
  let activeUsersLast7d = 0;
  let openFeedback = 0;
  let totalFeedback = 0;
  let bookmarks = 0;
  let versesRead = 0;
  let prayerLogs = 0;
  let dhikrSessions = 0;

  if (await isDbAvailable()) {
    try {
      const db = getDb();
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      [
        totalUsers,
        signupsLast7d,
        activeUsersLast7d,
        openFeedback,
        totalFeedback,
        bookmarks,
        versesRead,
        prayerLogs,
        dhikrSessions,
      ] = await Promise.all([
        db.user.count(),
        db.user.count({ where: { createdAt: { gte: weekAgo } } }),
        db.user.count({ where: { lastLoginAt: { gte: weekAgo } } }),
        db.feedback.count({ where: { status: 'OPEN' } }),
        db.feedback.count(),
        db.bookmark.count(),
        db.readingProgress.count(),
        db.prayerLog.count(),
        db.dhikrSession.count(),
      ]);
    } catch {
      // DB hiccup — report zeros with source 'limited' rather than failing.
    }
  }

  return NextResponse.json(
    {
      source: 'limited', // no event pipeline yet; UI must label these accordingly
      totalUsers,
      signupsLast7d,
      activeUsersLast7d,
      openFeedback,
      totalFeedback,
      engagement: {
        bookmarks,
        versesRead,
        prayerLogs,
        dhikrSessions,
      },
      providerStatus: {
        ga: analyticsConfig.ga.enabled,
        posthog: analyticsConfig.posthog.enabled,
        mixpanel: analyticsConfig.mixpanel.enabled,
      },
    },
    { headers: NO_STORE }
  );
}
