import { NextRequest, NextResponse } from 'next/server';
import { AUDIO_CDN_BASE, EVERYAYAH_BASE, VERSES_AUDIO_BASE } from '@/lib/api-config';
import { fetchStreamWithFailover } from '@/lib/fetch-with-failover';
import { getSurahAndAyah } from '@/lib/audio-cache';
import { ISLAMIC_TO_VERSES } from '@/lib/audio-upstreams';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

// D6: allow long-lived responses on Vercel (bytes stream for as long as needed)
export const maxDuration = 60;

/**
 * Proxy per-ayah audio with CDN failover.
 * Primary: cdn.islamic.network. Fallback: everyayah.com equivalent reciter.
 */
const ISLAMIC_TO_EVERYAYAH: Record<string, string> = {
  'ar.alafasy': 'Alafasy_128kbps',
  'ar.abdulsamad': 'Abdul_Basit_Mujawwad_128kbps',
  'ar.husary': 'Husary_128kbps',
  'ar.minshawi': 'Minshawy_Murattal_128kbps',
  'ar.ahmedajamy': 'ahmed_ibn_ali_al_ajamy_128kbps',
  'ar.abdullahbasfar': 'Abdullah_Basfar_192kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps',
  'ar.muhammadayyoub': 'Muhammad_Ayyoub_128kbps',
};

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
  { params }: { params: Promise<{ reciter: string; ayah: string }> },
) {
  const { reciter, ayah: ayahStr } = await params;

  if (!(await checkRateLimit(`audio-ayah:${getClientIp(request)}`, { limit: 300, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const ayahNum = Number(ayahStr);
  if (!Number.isInteger(ayahNum) || ayahNum < 1 || ayahNum > 6236) {
    return NextResponse.json({ error: 'Invalid ayah number' }, { status: 400 });
  }

  // Reciter allowlist (F054): only known ar.* ids with a configured upstream
  // (plus everyayah failover) are proxied. Previously any `ar.<junk>` was
  // forwarded to the CDN. To add a reciter, extend ISLAMIC_TO_EVERYAYAH.
  if (!Object.prototype.hasOwnProperty.call(ISLAMIC_TO_EVERYAYAH, reciter)) {
    return NextResponse.json({ error: 'Unknown reciter' }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const quality = parseInt(searchParams.get('quality') || '128', 10);
  if (quality !== 64 && quality !== 128) {
    return NextResponse.json({ error: 'Invalid quality (use 64 or 128)' }, { status: 400 });
  }

  // Build failover URL list
  const urls: string[] = [];
  const primaryUrl = `${AUDIO_CDN_BASE}/${quality}/${reciter}/${ayahNum}.mp3`;
  urls.push(primaryUrl);

  const { surah, ayah } = getSurahAndAyah(ayahNum);
  const file = `${String(surah).padStart(3, '0')}${String(ayah).padStart(3, '0')}`;

  // Reachable fallback for networks where the CDN is unavailable.
  const versesFolder = ISLAMIC_TO_VERSES[reciter];
  if (versesFolder) {
    urls.push(`${VERSES_AUDIO_BASE}/${versesFolder}/mp3/${file}.mp3`);
  }

  // Fallback: everyayah equivalent reciter (per-ayah file)
  const everyayahFolder = ISLAMIC_TO_EVERYAYAH[reciter];
  if (everyayahFolder) {
    urls.push(`${EVERYAYAH_BASE}/${everyayahFolder}/${file}.mp3`);
  }

  // D2: stream the audio through unbuffered, forwarding Range for seeking
  const result = await fetchStreamWithFailover(urls, {
    timeoutMs: 10000,
    range: request.headers.get('range'),
  });

  if (!result || !result.body) {
    return NextResponse.json({ error: 'All audio sources failed' }, { status: 502 });
  }

  // Only serve real audio: anything else (HTML/JS from a compromised or
  // mistyped upstream) would be edge-cached immutable for 7 days (F054).
  if (!result.contentType || !result.contentType.toLowerCase().startsWith('audio/')) {
    return NextResponse.json({ error: 'Upstream returned non-audio content' }, { status: 502 });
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
