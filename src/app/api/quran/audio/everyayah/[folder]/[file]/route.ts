import { NextRequest, NextResponse } from 'next/server';
import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';
import { fetchStreamWithFailover } from '@/lib/fetch-with-failover';
import { getAbsoluteAyahNumber } from '@/lib/audio-cache';
import { createLogger } from '@/lib/logger';

const log = createLogger('quran/audio/everyayah');

// D6: allow long-lived responses on Vercel
export const maxDuration = 60;

/**
 * Fallback map: everyayah folder → cdn.islamic.network reciter + the bitrates
 * that reciter actually serves (some only exist at 64 or 192; a wrong bitrate
 * 403s). URLs are tried in order, so the first available bitrate wins.
 * Reciters without a CDN equivalent are not in this map — everyayah is their
 * only source.
 */
const EVERYAYAH_TO_ISLAMIC: Record<string, { id: string; qualities: number[] }> = {
  'Alafasy_128kbps': { id: 'ar.alafasy', qualities: [128, 64] },
  'Abdul_Basit_Mujawwad_128kbps': { id: 'ar.abdulsamad', qualities: [64, 192] },
  'Abdul_Basit_Murattal_192kbps': { id: 'ar.abdulbasitmurattal', qualities: [192, 128, 64] },
  'Husary_128kbps': { id: 'ar.husary', qualities: [128, 64] },
  'Husary_128kbps_Mujawwad': { id: 'ar.husarymujawwad', qualities: [128, 64, 192] },
  'Minshawy_Mujawwad_192kbps': { id: 'ar.minshawimujawwad', qualities: [192, 128, 64] },
  'Minshawy_Murattal_128kbps': { id: 'ar.minshawi', qualities: [128, 64] },
  'ahmed_ibn_ali_al_ajamy_128kbps': { id: 'ar.ahmedajamy', qualities: [128, 64] },
  'Abdullah_Basfar_192kbps': { id: 'ar.abdullahbasfar', qualities: [192, 64] },
  // Note the hyphen — must stay quoted.
  'Abdurrahmaan_As-Sudais_192kbps': { id: 'ar.abdurrahmaansudais', qualities: [192, 64] },
  'Muhammad_Ayyoub_128kbps': { id: 'ar.muhammadayyoub', qualities: [128, 64] },
  'Abu_Bakr_Ash-Shaatree_128kbps': { id: 'ar.shaatree', qualities: [128, 64, 192] },
  'MaherAlMuaiqly128kbps': { id: 'ar.mahermuaiqly', qualities: [128, 64, 192] },
  'Saood_ash-Shuraym_128kbps': { id: 'ar.saoodshuraym', qualities: [128, 64, 192] },
  'Muhammad_Jibreel_128kbps': { id: 'ar.muhammadjibreel', qualities: [128, 64, 192] },
  'Hani_Rifai_192kbps': { id: 'ar.hanirifai', qualities: [192, 128, 64] },
  'Hudhaify_128kbps': { id: 'ar.hudhaify', qualities: [128, 64, 192] },
};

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
