import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
import { cachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/tafsir');

// D6: tafsir payloads are fetched upstream; 30s is ample
export const maxDuration = 30;

/** D1: shared L1 → L2 (Redis) cache — survives cold starts when configured. */
const CACHE_TTL_SEC = 30 * 60;

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const surahNum = Number(id);
  if (!Number.isInteger(surahNum) || surahNum < 1 || surahNum > 114) {
    return NextResponse.json({ code: 400, status: 'Invalid surah number' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const ayah = searchParams.get('ayah');
  if (ayah !== null && (!/^\d+$/.test(ayah) || Number(ayah) < 1 || Number(ayah) > 286)) {
    return NextResponse.json({ code: 400, status: 'Invalid ayah number' }, { status: 400 });
  }
  // Sanitize tafsir edition against known pattern to prevent cache-key abuse
  const rawEdition = searchParams.get('edition');
  const edition = rawEdition && /^(ar\.muyassar|[a-z]{2}\.tafsir\.[a-z]+)$/.test(rawEdition)
    ? rawEdition
    : 'en.tafsir.saadi';

  const cacheKey = `tafsir:${surahNum}:${ayah || 'all'}:${edition}`;

  try {
    const payload = await cachedJson<{ code: number; status: string; data?: any; filtered?: unknown; notFound?: boolean }>(
      cacheKey,
      CACHE_TTL_SEC,
      async () => {
        const res = await fetch(`${API_BASE}/surah/${surahNum}/${edition}`, {
          next: { revalidate: 3600 },
        });
        // Throw on upstream failure so the error is NOT cached (F051):
        // a transient upstream outage previously became a 30-min 404 lock-in.
        if (!res.ok) throw new Error(`upstream tafsir ${res.status}`);

        const result = await res.json();
        // alquran.cloud reports missing resources as HTTP 200 + body code 404
        if (result.code !== 200) throw new Error(`upstream tafsir body code ${result.code}`);

        if (ayah) {
          // Return only the specific ayah's tafsir
          const ayahNum = parseInt(ayah, 10);
          const ayahData = result.data?.ayahs?.find(
            (a: { numberInSurah: number }) => a.numberInSurah === ayahNum
          );
          if (!ayahData) return { code: 404, status: 'Ayah not found in tafsir' };

          return {
            code: result.code,
            status: result.status,
            data: {
              number: result.data.number,
              name: result.data.name,
              englishName: result.data.englishName,
              englishNameTranslation: result.data.englishNameTranslation,
              numberOfAyahs: result.data.numberOfAyahs,
              revelationType: result.data.revelationType,
              ayah: ayahData,
            },
          };
        }

        return result;
      }
    );

    return NextResponse.json(payload, {
      status: payload.code === 404 ? 404 : 200,
      headers: payload.code === 404 ? undefined : cdnCacheHeaders(CACHE_TTL_SEC),
    });
  } catch (error) {
    log.error('tafsir failed', { id: surahNum, error });
    return NextResponse.json({ code: 502, status: 'Error' }, { status: 502 });
  }
}
