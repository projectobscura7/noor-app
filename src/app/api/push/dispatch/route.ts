import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { NO_STORE } from '@/lib/cache-headers';
import { apiError, apiUnauthorized } from '@/lib/api-response';
import { dispatchDuePushReminders } from '@/lib/push-dispatch';
import { pushConfigured } from '@/lib/push-config';

export const dynamic = 'force-dynamic';
// A pass fetches and sends up to 500 notifications.
export const maxDuration = 60;

function authorized(request: NextRequest): boolean {
  const secret = (process.env.PUSH_DISPATCH_SECRET || '').trim();
  if (!secret) return false;
  const provided = request.headers.get('x-push-dispatch-secret') || '';
  const expected = Buffer.from(secret);
  const actual = Buffer.from(provided);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function run(request: NextRequest) {
  if (!authorized(request)) return apiUnauthorized();
  if (!pushConfigured()) {
    return apiError('Push notifications are not configured', 503);
  }
  const result = await dispatchDuePushReminders();
  return NextResponse.json(result, { headers: NO_STORE });
}

/** External cron (self-hosted) and manual runs. */
export async function POST(request: NextRequest) {
  return run(request);
}

/** Vercel cron issues GET requests. */
export async function GET(request: NextRequest) {
  return run(request);
}
