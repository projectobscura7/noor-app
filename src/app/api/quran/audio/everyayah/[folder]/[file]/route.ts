import { NextRequest, NextResponse } from 'next/server';
import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';
import { fetchStreamWithFailover } from '@/lib/fetch-with-failover';
import { EVERYAYAH_TO_ISLAMIC, getAbsoluteAyahNumber } from '@/lib/audio-upstreams';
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

  // Failover: CDN first when this reciter exists there (fast, reliable), then
  // everyayah. For CDN-less reciters everyayah is the only source.
  const urls: string[] = [];
  const cdnFallback = EVERYAYAH_TO_ISLAMIC[folder];
  if (cdnFallback) {
    const surah = Number(file.slice(0, 3));
    const ayahInSurah = Number(file.slice(3));
    const absoluteAyah = getAbsoluteAyahNumber(surah, ayahInSurah);
    if (Number.isInteger(absoluteAyah) && absoluteAyah >= 1) {
      for (const quality of cdnFallback.qualities) {
        urls.push(`${AUDIO_CDN_BASE}/${quality}/${cdnFallback.id}/${absoluteAyah}.mp3`);
      }
    }
  }
  urls.push(`${EVERYAYAH_BASE}/${folder}/${file}.mp3`);

  // D2: unbuffered streaming proxy (Range forwarded for seeking).
  // Fail fast: an unreachable everyayah otherwise stalls each ayah for 20s+
  // (retries × timeout), which makes a bulk download hang for minutes.
  const result = await fetchStreamWithFailover(urls, {
    timeoutMs: 8000,
    retries: 0,
    range: request.headers.get('range'),
  });

  if (!result || !result.body) {
    log.error('audio source failed', { folder, file, range: request.headers.get('range') ?? null });
    return NextResponse.json({ error: 'Audio source failed' }, { status: 502 });
  }

  // Some CDN bitrates respond as octet-stream; normalize so the player and the
  // immutable cache see a real audio type.
  const rawType = result.contentType || '';
  const contentType = rawType.toLowerCase().startsWith('audio/')
    ? rawType
    : 'audio/mpeg';

  const headers: Record<string, string> = {
    'Content-Type': contentType,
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
