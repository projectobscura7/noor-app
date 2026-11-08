import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';
import { cachedJson } from '@/lib/kv';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
const API_BASE = QURAN_API_BASE;

const log = createLogger('quran/tafsir');

// D6: tafsir payloads are fetched upstream; 30s is ample
export const maxDuration = 30;

/** D1: shared L1 → L2 (Redis) cache — survives cold starts when configured. */
const CACHE_TTL_SEC = 30 * 60;

const DEFAULT_EDITION = 'en.tafsir.saadi';

/**
 * Explicit allowlist (F073): an unsupported edition used to be silently
 * rewritten to As-Sa'di and returned as 200, so a client asking for Urdu
 * received English without any signal. The catalog ids come from the same
 * data the library UI renders; the two defaults are always accepted.
 */
const ALLOWED_EDITIONS = new Set<string>([
  DEFAULT_EDITION,
  'ar.muyassar',
  ...TAFSIR_EDITIONS.map((edition) => edition.id),
]);

const EDITION_RE = /^[a-z]{2,3}\.[a-z0-9]{2,32}(\.[a-z0-9]{2,32})?$/;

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

  // Normalize the ayah once (F057): zero-padded variants used to mint
  // unlimited distinct cache keys for the same ayah.
  const ayahRaw = searchParams.get('ayah');
  const ayahNum = ayahRaw === null ? null : Number(ayahRaw);
  if (
    ayahRaw !== null &&
    (!/^\d{1,3}$/.test(ayahRaw) || !Number.isInteger(ayahNum) || (ayahNum as number) < 1 || (ayahNum as number) > 286)
  ) {
    return NextResponse.json({ code: 400, status: 'Invalid ayah number' }, { status: 400 });
  }

  // Reject unsupported editions instead of substituting content.
  const rawEdition = (searchParams.get('edition') || '').trim().slice(0, 64);
  const edition = rawEdition || DEFAULT_EDITION;
  if (!EDITION_RE.test(edition) || !ALLOWED_EDITIONS.has(edition)) {
    return NextResponse.json(
      { code: 400, status: `Unsupported tafsir edition: ${edition}` },
      { status: 400 }
    );
  }

  const cacheKey = `tafsir:${surahNum}:${ayahNum ?? 'all'}:${edition}`;

  try {
    const payload = await cachedJson<{
      code: number;
      status: string;
      data?: any;
      filtered?: unknown;
      notFound?: boolean;
    }>(cacheKey, CACHE_TTL_SEC, async () => {
      // `cache: 'no-store'`: Next's fetch cache stored upstream 200 bodies for
      // an hour even when the body carried an error code (F073), so a missing
      // resource stayed a 502 for the whole TTL. Successful payloads are
      // cached by cachedJson instead.
      const res = await fetch(`${API_BASE}/surah/${surahNum}/${edition}`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(`upstream tafsir ${res.status}`);

      const result = await res.json();
      // alquran.cloud reports missing resources as HTTP 200 + body code 404.
      if (result.code === 404) {
        return { code: 404, status: 'Tafsir not found' };
      }
      if (result.code !== 200) throw new Error(`upstream tafsir body code ${result.code}`);

      if (ayahNum !== null) {
        // Return only the specific ayah's tafsir
        const ayahData = result.data?.ayahs?.find(
          (a: { numberInSurah: number }) => a.numberInSurah === ayahNum
        );
        if (!ayahData) return { code: 404, status: 'Ayah not found in tafsir' };

        return {
          code: result.code,
          status: result.status,
          edition,
          data: {
            number: result.data.number,
            name: result.data.name,
            englishName: result.data.englishName,
            englishNameTranslation: result.data.englishNameTranslation,
            numberOfAyahs: result.data.numberOfAyahs,
            revelationType: result.data.revelationType,
            ayah: ayahData,
            edition,
          },
        };
      }

      return { ...result, edition };
    });

    return NextResponse.json(payload, {
      status: payload.code === 404 ? 404 : 200,
      headers: payload.code === 404 ? undefined : cdnCacheHeaders(CACHE_TTL_SEC),
    });
  } catch (error) {
    log.error('tafsir failed', { id: surahNum, edition, error });
    return NextResponse.json({ code: 502, status: 'Error' }, { status: 502 });
  }
}
