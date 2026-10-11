import { NextRequest, NextResponse } from 'next/server';
import { checkAdminAuth } from '@/lib/admin-auth';
import { analyticsConfig } from '@/lib/analytics-config';

const MOCK_EVENTS = [
  { eventName: 'page_view', count: 1247, timestamp: new Date().toISOString() },
  { eventName: 'cta_click', count: 342, timestamp: new Date().toISOString() },
  { eventName: 'form_submit', count: 156, timestamp: new Date().toISOString() },
  { eventName: 'feature_interaction', count: 89, timestamp: new Date().toISOString() },
  { eventName: 'auth_event', count: 67, timestamp: new Date().toISOString() },
  { eventName: 'scroll_depth', count: 523, timestamp: new Date().toISOString() },
  { eventName: 'app_engagement', count: 234, timestamp: new Date().toISOString() },
  { eventName: 'session_event', count: 45, timestamp: new Date().toISOString() },
];

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const totalEvents = MOCK_EVENTS.reduce((sum, e) => sum + e.count, 0);
  const eventsToday = Math.floor(totalEvents * 0.15);
  const totalUsers = Math.floor(totalEvents / 12);

  return NextResponse.json({
    totalEvents,
    totalUsers,
    eventsToday,
    topEvents: MOCK_EVENTS,
    providerStatus: {
      ga: analyticsConfig.ga.enabled,
      posthog: analyticsConfig.posthog.enabled,
      mixpanel: analyticsConfig.mixpanel.enabled,
    },
  });
}