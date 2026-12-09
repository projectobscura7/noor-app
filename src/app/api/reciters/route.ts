import { NextResponse } from 'next/server';
import { getPublicReciters } from '@/lib/reciter-catalog';

export const maxDuration = 30;

export async function GET() {
  // The catalog lib owns DB availability, static fallback, caching and
  // surahUrl validation so the audio proxy uses exactly the same reciter set.
  const { reciters, source } = await getPublicReciters();

  return NextResponse.json(
    { reciters, source },
    { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
  );
}
