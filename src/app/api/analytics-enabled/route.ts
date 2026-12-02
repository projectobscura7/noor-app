import { NextResponse } from 'next/server';
import { analyticsEnabled } from '@/lib/analytics-server';
import { cdnCacheHeaders } from '@/lib/cache-headers';

export const maxDuration = 10;

/**
 * Public runtime read of the admin analytics opt-in. The root layout is static
 * (no request headers), so the provider cannot receive this at build time.
 * Cached briefly at the CDN; a DB outage resolves to `enabled: false`.
 */
export async function GET() {
  const enabled = await analyticsEnabled();
  return NextResponse.json({ enabled }, { headers: cdnCacheHeaders(60) });
}
