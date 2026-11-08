import { NextRequest, NextResponse } from 'next/server';
import { EVERYAYAH_BASE } from '@/lib/api-config';
import { fetchStreamWithFailover } from '@/lib/fetch-with-failover';
import { createLogger } from '@/lib/logger';

const log = createLogger('quran/audio/everyayah');

// D6: allow long-lived responses on Vercel
export const maxDuration = 60;

/**
 * Proxy per-ayah MP3s from everyayah.com with failover to archive.org mirror.
 * URL pattern: /api/quran/audio/everyayah/{folder}/{surah_ayah}
 */
export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range',
      'Access-Control-Max-Age': '86400',
    },
  });
}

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

  // D2: unbuffered streaming proxy (Range forwarded for seeking)
  const result = await fetchStreamWithFailover(urls, {
    timeoutMs: 15000,
    range: request.headers.get('range'),
  });

  if (!result || !result.body) {
    log.error('audio source failed', { folder, file, range: request.headers.get('range') ?? null });
    return NextResponse.json({ error: 'Audio source failed' }, { status: 502 });
  }

  const headers: Record<string, string> = {
    'Content-Type': result.contentType,
    'Cache-Control': 'public, max-age=604800, immutable',
    'Accept-Ranges': result.acceptRanges || 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };
  if (result.contentLength !== null && !Number.isNaN(result.contentLength)) {
    headers['Content-Length'] = String(result.contentLength);
  }
  if (result.contentRange) headers['Content-Range'] = result.contentRange;

  return new NextResponse(result.body, { status: result.status, headers });
}
