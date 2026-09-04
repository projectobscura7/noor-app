import { NextRequest, NextResponse } from 'next/server';
import { EVERYAYAH_BASE } from '@/lib/api-config';
import { fetchWithFailover } from '@/lib/fetch-with-failover';

/**
 * Proxy per-ayah MP3s from everyayah.com with failover to archive.org mirror.
 * URL pattern: /api/quran/audio/everyayah/{folder}/{surah_ayah}
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ folder: string; file: string }> },
) {
  const { folder, file } = await params;

  if (!/^[a-zA-Z0-9_-]+$/.test(folder)) {
    return NextResponse.json({ error: 'Invalid folder' }, { status: 400 });
  }
  if (!/^\d{6}$/.test(file)) {
    return NextResponse.json({ error: 'Invalid file (use SSSAAA)' }, { status: 400 });
  }

  // Failover: primary everyayah.com, fallback to archive.org item if folder maps there
  const urls = [
    `${EVERYAYAH_BASE}/${folder}/${file}.mp3`,
  ];

  const result = await fetchWithFailover(urls, { timeoutMs: 15000, useCache: true });

  if (!result) {
    return NextResponse.json({ error: 'Audio source failed' }, { status: 502 });
  }

  return new NextResponse(result.body, {
    status: 200,
    headers: {
      'Content-Type': result.contentType,
      'Content-Length': result.contentLength.toString(),
      'Cache-Control': 'public, max-age=604800, immutable',
      'Accept-Ranges': 'bytes',
    },
  });
}
