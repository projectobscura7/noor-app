import { NextResponse } from 'next/server';
import { NO_STORE } from '@/lib/cache-headers';
import { getFeatureFlags } from '@/lib/feature-flags-server';

export const dynamic = 'force-dynamic';

/**
 * Public feature switches for the app shell. Values are the resolved flags
 * (database overrides, otherwise shipped defaults); `no-store` keeps a kill
 * switch from sticking at a CDN.
 */
export async function GET() {
  const flags = await getFeatureFlags();
  return NextResponse.json({ flags }, { headers: NO_STORE });
}
