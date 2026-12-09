import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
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
import { createSemaphore } from '@/lib/upstream-semaphore';

const log = createLogger('quran/audio/bundle');

// Upstream fetches happen server-side (no browser per-origin connection cap),
// so a whole surah arrives as ONE browser request instead of up to 286.
export const maxDuration = 60;

// Headers are fetched in parallel; frame bodies are written one at a time
// (the wire format must not interleave). Upstream responses without a usable
// Content-Length are buffered, so a bounded worker count still matters.
const FETCH_CONCURRENCY = 12;
const FETCH_TIMEOUT_MS = 10000;
/**
 * Process-wide ceiling on upstream streams that are open or queued for a
 * write, shared by every live bundle. Rate limiting is per IP, so without
 * this a burst of bundles from many clients could multiply the per-request
 * worker cap by the number of requests and exhaust upstream connections /
 * memory. An ayah that cannot get a slot in time is skipped, which the
 * client already handles by falling back to per-ayah downloads.
 */
const UPSTREAM_SLOT_LIMIT = 24;
const UPSTREAM_SLOT_WAIT_MS = 10000;
/** Refuse absurd upstream sizes instead of buffering them. */
const MAX_AYAH_BYTES = 16 * 1024 * 1024;
/** A single frame must not hold the write lock longer than this. */
const FRAME_TIMEOUT_MS = 15000;
/** If this many ayahs fail before any succeeds, assume the upstream is down. */
const FAILURE_CIRCUIT_THRESHOLD = 20;

/** Shared across every request handled by this server process. */
const upstreamSlots = createSemaphore(UPSTREAM_SLOT_LIMIT);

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

interface AyahAudioSource {
  /** Exact frame length advertised by the upstream (or buffered byte count). */
  length: number;
  stream: ReadableStream<Uint8Array>;
  abort: () => void;
}

function bufferToStream(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(bytes);
      controller.close();
    },
  });
}

/**
 * Open an ayah from the first healthy upstream.
 *
 * Static MP3s normally advertise Content-Length, which lets the caller stream
 * the bytes straight into the bundle frame. Without it, the ayah is buffered
 * (the old behavior) so the length-prefixed wire format stays valid.
 */
async function openAyahAudio(
  urls: string[],
  signal: AbortSignal
): Promise<AyahAudioSource | null> {
  for (const url of urls) {
    if (signal.aborted) return null;
    const controller = new AbortController();
    const abortSource = () => controller.abort();
    let headersTimeout: ReturnType<typeof setTimeout> | null = setTimeout(
      abortSource,
      FETCH_TIMEOUT_MS
    );

    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': 'NoorApp/1.0' },
        cache: 'no-store',
        signal: AbortSignal.any([signal, controller.signal]),
      });
      if (headersTimeout) {
        clearTimeout(headersTimeout);
        headersTimeout = null;
      }
      if (!response.ok) {
        void response.body?.cancel().catch(() => {});
        continue;
      }

      const declared = Number(response.headers.get('content-length'));
      if (response.body && Number.isFinite(declared) && declared > 0) {
        if (declared > MAX_AYAH_BYTES) {
          void response.body.cancel().catch(() => {});
          continue;
        }
        return { length: declared, stream: response.body, abort: abortSource };
      }

      // No usable Content-Length: buffer this one so the frame length is known.
      const bodyTimeout = setTimeout(abortSource, FETCH_TIMEOUT_MS);
      try {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength > 0) {
          return { length: bytes.byteLength, stream: bufferToStream(bytes), abort: abortSource };
        }
      } finally {
        clearTimeout(bodyTimeout);
      }
    } catch {
      // Timeout / network error — try the next upstream.
    } finally {
      if (headersTimeout) clearTimeout(headersTimeout);
      if (signal.aborted) controller.abort();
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
    return apiRateLimited();
  }

  if (!isKnownReciter(reciter)) {
    return apiError('Unknown reciter', 400);
  }
  if (!/^\d{1,3}$/.test(surah)) {
    return apiError('Invalid surah', 400);
  }
  const surahNumber = Number(surah);
  if (surahNumber < 1 || surahNumber > 114) {
    return apiError('Invalid surah', 400);
  }

  const qualityParam = request.nextUrl.searchParams.get('quality');
  let qualityOverride: number | undefined;
  if (qualityParam !== null) {
    const parsed = Number(qualityParam);
    if (!(VALID_QUALITIES as readonly number[]).includes(parsed)) {
      return apiError('Invalid quality', 400);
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
      return apiError('only list too long', 400);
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
      return apiError('No valid ayahs', 400);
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

      // Frame writes are serialized: the wire format is header + exactly
      // `length` bytes, so chunks from two ayahs must never interleave.
      let writeChain: Promise<void> = Promise.resolve();
      const writeFrame = (source: AyahAudioSource, ayahInSurah: number): Promise<void> => {
        const run = writeChain.then(async () => {
          controller.enqueue(frameHeader(ayahInSurah, source.length));
          const reader = source.stream.getReader();
          const frameTimeout = setTimeout(() => source.abort(), FRAME_TIMEOUT_MS);
          let remaining = source.length;
          try {
            while (remaining > 0) {
              const { done, value } = await reader.read();
              if (done) throw new Error('upstream audio ended early');
              const chunk =
                value.byteLength > remaining ? value.subarray(0, remaining) : value;
              if (chunk.byteLength > 0) {
                controller.enqueue(chunk);
                remaining -= chunk.byteLength;
              }
            }
            // Content-Length was exact; discard any trailing bytes so the
            // next header starts at the right offset.
            await reader.cancel().catch(() => {});
          } finally {
            clearTimeout(frameTimeout);
            try {
              reader.releaseLock();
            } catch {
              // Reader already released.
            }
          }
        });

        // Keep the chain alive after a failed frame; the worker still throws.
        writeChain = run.then(
          () => undefined,
          () => undefined
        );
        return run;
      };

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

          // Wait for a process-wide slot before opening another upstream
          // stream. The wait is abortable (client gone, circuit opened) and
          // bounded, so one slow bundle cannot starve the others for long.
          const waitController = new AbortController();
          const waitTimeout = setTimeout(
            () => waitController.abort(),
            UPSTREAM_SLOT_WAIT_MS
          );
          let release: (() => void) | null = null;
          try {
            release = await upstreamSlots.acquire(
              AbortSignal.any([abort.signal, waitController.signal])
            );
          } catch {
            if (abort.signal.aborted) return;
            // Timed out waiting for a slot: skip this ayah; the client
            // downloads it individually from the per-ayah route.
            failed++;
            continue;
          } finally {
            clearTimeout(waitTimeout);
          }

          try {
            const source = await openAyahAudio(urls, abort.signal);

            if (abort.signal.aborted) return;
            if (!source) {
              failed++;
              if (completed === 0 && failed >= FAILURE_CIRCUIT_THRESHOLD) {
                circuitOpen = true;
                abort.abort();
                return;
              }
              continue;
            }

            await writeFrame(source, ayahInSurah);
            completed++;
          } finally {
            release();
          }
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
        abort.abort();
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
