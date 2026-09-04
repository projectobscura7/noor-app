import { NextRequest, NextResponse } from 'next/server';

import { QURAN_API_BASE } from '@/lib/api-config';
const API_BASE = QURAN_API_BASE;

const CACHE = new Map<string, { data: unknown; timestamp: number }>();
const CACHE_TTL = 1000 * 60 * 30;
const CACHE_MAX = 200;

function getCached(key: string) {
  const entry = CACHE.get(key);
  if (entry && Date.now() - entry.timestamp < CACHE_TTL) {
    CACHE.delete(key);
    CACHE.set(key, entry);
    return entry.data;
  }
  if (entry) CACHE.delete(key);
  return null;
}

function setCache(key: string, data: unknown) {
  if (CACHE.size >= CACHE_MAX) {
    const oldest = CACHE.keys().next().value;
    if (oldest) CACHE.delete(oldest);
  }
  CACHE.set(key, { data, timestamp: Date.now() });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const ayah = searchParams.get('ayah');
  // Sanitize tafsir edition against known pattern to prevent cache-key abuse
  const rawEdition = searchParams.get('edition');
  const edition = rawEdition && /^(ar\.muyassar|[a-z]{2}\.tafsir\.[a-z]+)$/.test(rawEdition)
    ? rawEdition
    : 'en.tafsir.saadi';

  const cacheKey = `tafsir:${id}:${ayah || 'all'}:${edition}`;
  const cached = getCached(cacheKey);
  if (cached) return NextResponse.json(cached);

  try {
    const res = await fetch(`${API_BASE}/surah/${id}/${edition}`, {
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json({ code: 404, status: 'Not Found' }, { status: 404 });
    }

    const result = await res.json();

    if (ayah) {
      // Return only the specific ayah's tafsir
      const ayahNum = parseInt(ayah, 10);
      const ayahData = result.data?.ayahs?.find(
        (a: { numberInSurah: number }) => a.numberInSurah === ayahNum
      );

      if (!ayahData) {
        return NextResponse.json(
          { code: 404, status: 'Ayah not found in tafsir' },
          { status: 404 }
        );
      }

      const filtered = {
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

      setCache(cacheKey, filtered);
      return NextResponse.json(filtered);
    }

    setCache(cacheKey, result);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Tafsir fetch error:', error);
    return NextResponse.json({ code: 500, status: 'Error' }, { status: 500 });
  }
}