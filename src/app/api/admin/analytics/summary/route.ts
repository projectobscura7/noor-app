import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { analyticsConfig } from '@/lib/analytics-config';
import { getDb, isDbAvailable } from '@/lib/db';

export const maxDuration = 30;

/**
 * F005: the dashboard previously served hardcoded invented numbers as real
 * traffic. There is no event-ingestion pipeline yet, so return REAL aggregate
 * signals we do have (user count, recent signups, feedback volume) and
 * explicitly mark the summary as `source: 'limited'` — the UI must not
 * present these numbers as full analytics.
 */
export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let totalUsers = 0;
  let signupsLast7d = 0;
  let openFeedback = 0;

  if (await isDbAvailable()) {
    try {
      const db = getDb();
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      [totalUsers, signupsLast7d, openFeedback] = await Promise.all([
        db.user.count(),
        db.user.count({ where: { createdAt: { gte: weekAgo } } }),
        db.feedback.count({ where: { status: 'OPEN' } }),
      ]);
    } catch {
      // DB hiccup — report zeros with source 'limited' rather than failing.
    }
  }

  return NextResponse.json({
    source: 'limited', // no event pipeline yet; UI must label these accordingly
    totalUsers,
    signupsLast7d,
    openFeedback,
    providerStatus: {
      ga: analyticsConfig.ga.enabled,
      posthog: analyticsConfig.posthog.enabled,
      mixpanel: analyticsConfig.mixpanel.enabled,
    },
  });
}
