import { NextRequest, NextResponse } from 'next/server';
import {
  getAyahCount,
  getAbsoluteAyahNumber,
  getAudioUpstreamUrls,
  getCachedArchiveBase,
  getReciterFolder,
  hasCdnMapping,
  isKnownReciter,
  resolveArchiveBase,
  VALID_QUALITIES,
} from '@/lib/audio-upstreams';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('quran/audio/bundle');

// Upstream fetches happen server-side (no browser per-origin connection cap),
// so a whole surah arrives as ONE browser request instead of up to 286.
export const maxDuration = 60;

// Heavy: each worker buffers a whole ayah. 12 keeps peak memory bounded on
// the documented single-VPS standalone deployment.
const FETCH_CONCURRENCY = 12;
const FETCH_TIMEOUT_MS = 10000;
/** If this many ayahs fail before any succeeds, assume the upstream is down. */
const FAILURE_CIRCUIT_THRESHOLD = 20;

/**
 * Wire format (little-endian), streamed:
 *   "NBR1"
 *   repeated: uint32 ayahInSurah | uint32 length | length bytes of MP3
 *   terminator: uint32 0 | uint32 0
 *
 * Frames may arrive in any order; failed ayahs are simply omitted, so the
 * client falls back to per-ayah downloads for whatever is missing.
 */
const MAGIC = [0x4e, 0x42, 0x52, 0x31]; // NBR1

async function fetchAyahAudio(
  urls: string[],
  signal: AbortSignal
): Promise<Uint8Array | null> {
  for (const url of urls) {
    if (signal.aborted) return null;
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'NoorApp/1.0' },
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(FETCH_TIMEOUT_MS)]),
      });
      if (!response.ok) continue;
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.byteLength > 0) return bytes;
    } catch {
      // Timeout / network error — try the next upstream.
    }
  }
  return null;
}

function frameHeader(ayahInSurah: number, length: number): Uint8Array {
  const header = new Uint8Array(8);
  const view = new DataView(header.buffer);
  view.setUint32(0, ayahInSurah, true);
  view.setUint32(4, length, true);
  return header;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ reciter: string; surah: string }> }
) {
  const { reciter, surah } = await params;

  // Whole-surah downloads relay hundreds of MB from upstream.
  if (!(await checkRateLimit(`audio-bundle:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  if (!isKnownReciter(reciter)) {
    return NextResponse.json({ error: 'Unknown reciter' }, { status: 400 });
  }
  if (!/^\d{1,3}$/.test(surah)) {
    return NextResponse.json({ error: 'Invalid surah' }, { status: 400 });
  }
  const surahNumber = Number(surah);
  if (surahNumber < 1 || surahNumber > 114) {
    return NextResponse.json({ error: 'Invalid surah' }, { status: 400 });
  }

  const qualityParam = request.nextUrl.searchParams.get('quality');
  let qualityOverride: number | undefined;
  if (qualityParam !== null) {
    const parsed = Number(qualityParam);
    if (!(VALID_QUALITIES as readonly number[]).includes(parsed)) {
      return NextResponse.json({ error: 'Invalid quality' }, { status: 400 });
    }
    qualityOverride = parsed;
  }

  const ayahCount = getAyahCount(surahNumber);

  // Optional subset (used when resuming a partially-cached surah, so cached
  // ayahs are not downloaded twice). Values are ayah-in-surah numbers.
  const onlyParam = request.nextUrl.searchParams.get('only');
  let targets: number[];
  if (onlyParam !== null) {
    if (onlyParam.length > 4096) {
      return NextResponse.json({ error: 'only list too long' }, { status: 400 });
    }
    const wanted = new Set<number>();
    for (const part of onlyParam.split(',')) {
      const value = Number(part);
      if (Number.isInteger(value) && value >= 1 && value <= ayahCount) {
        wanted.add(value);
      }
    }
    targets = [...wanted].sort((a, b) => a - b);
    if (targets.length === 0) {
      return NextResponse.json({ error: 'No valid ayahs' }, { status: 400 });
    }
  } else {
    targets = Array.from({ length: ayahCount }, (_, i) => i + 1);
  }

  // Direct archive storage nodes skip a ~2 s redirect per request. Resolve
  // once per surah; only when the archive is the primary source (reciters
  // without a CDN twin). CDN-backed reciters use a cached node if any.
  const folder = getReciterFolder(reciter);
  const archiveBase = folder
    ? hasCdnMapping(folder)
      ? getCachedArchiveBase(folder, surahNumber)
      : await resolveArchiveBase(folder, surahNumber)
    : null;

  const abort = new AbortController();
  let clientGone = false;
  const onClientAbort = () => {
    clientGone = true;
    abort.abort();
  };
  request.signal.addEventListener('abort', onClientAbort, { once: true });

  let nextIndex = 0;
  let completed = 0;
  let failed = 0;
  let circuitOpen = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(new Uint8Array(MAGIC));

      const worker = async () => {
        while (true) {
          if (circuitOpen || abort.signal.aborted) return;
          const index = nextIndex++;
          if (index >= targets.length) return;

          const ayahInSurah = targets[index];
          const absoluteAyah = getAbsoluteAyahNumber(surahNumber, ayahInSurah);
          const urls = getAudioUpstreamUrls(reciter, absoluteAyah, qualityOverride, {
            archiveBase,
          });
          const audio = await fetchAyahAudio(urls, abort.signal);

          if (abort.signal.aborted) return;
          if (!audio) {
            failed++;
            if (completed === 0 && failed >= FAILURE_CIRCUIT_THRESHOLD) {
              circuitOpen = true;
              abort.abort();
              return;
            }
            continue;
          }

          controller.enqueue(frameHeader(ayahInSurah, audio.byteLength));
          controller.enqueue(audio);
          completed++;
        }
      };

      try {
        await Promise.all(
          Array.from({ length: Math.min(FETCH_CONCURRENCY, targets.length) }, worker)
        );
        if (!clientGone) {
          controller.enqueue(frameHeader(0, 0)); // terminator
          controller.close();
        }
      } catch (error) {
        if (!clientGone) {
          log.error('bundle stream failed', {
            reciter,
            surah: surahNumber,
            completed,
            failed,
            error: error instanceof Error ? error.message : String(error),
          });
          try {
            controller.error(error);
          } catch {
            // Stream already closed/cancelled.
          }
        }
      } finally {
        request.signal.removeEventListener('abort', onClientAbort);
      }
    },
    cancel() {
      // Client went away (navigation/abort): stop upstream fetches.
      clientGone = true;
      abort.abort();
    },
  });

  log.info('bundle started', { reciter, surah: surahNumber, ayahCount });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'application/octet-stream',
      // Per-ayah entries are cached individually by the client; the bundle
      // itself is a transport, not a cacheable resource.
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
