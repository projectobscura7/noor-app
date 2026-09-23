import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
import { cachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/tajweed');

// D6: tajweed payloads are fetched upstream; 30s is ample
export const maxDuration = 30;

/** D1: shared L1 → L2 (Redis) cache — 24h freshness for tajweed text. */
const CACHE_TTL_SEC = 24 * 60 * 60;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const cacheKey = `tajweed:${id}`;

  try {
    const payload = await cachedJson<{ code: number; status: string; data?: unknown; notFound?: boolean }>(
      cacheKey,
      CACHE_TTL_SEC,
      async () => {
        const res = await fetch(`${API_BASE}/surah/${id}/quran-tajweed`, {
          next: { revalidate: 86400 },
        });
        if (!res.ok) return { code: 404, status: 'Not Found' };
        return res.json();
      }
    );

    return NextResponse.json(payload, {
      status: payload.code === 404 ? 404 : 200,
      headers: payload.code === 404 ? undefined : cdnCacheHeaders(CACHE_TTL_SEC),
    });
  } catch (error) {
    log.error('tajweed failed', { id, error });
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 500 });
  }
}
