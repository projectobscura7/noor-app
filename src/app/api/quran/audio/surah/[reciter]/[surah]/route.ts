import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { fetchStreamWithFailover } from '@/lib/fetch-with-failover';
import { getPublicReciters } from '@/lib/reciter-catalog';
import { buildSurahAudioUrl, isAllowedSurahAudioUrl } from '@/lib/surah-audio-url';
import { createLogger } from '@/lib/logger';

const log = createLogger('quran/audio-surah');

// D6: full-surah MP3s can be large; stream for as long as the client needs.
export const maxDuration = 60;

const RATE_LIMIT = { limit: 30, windowMs: 60_000 } as const;
const UPSTREAM_TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 3;

/**
 * Stream an admin-configured full-surah recitation through our origin.
 *
 * The stored template is substituted and SSRF-validated before the upstream
 * fetch; redirects are followed manually (max 3) with the same host allowlist
 * on every hop. Only `audio/*` responses are served.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ reciter: string; surah: string }> }
) {
  const { reciter: reciterId, surah: surahParam } = await params;
  const surahNumber = Number(surahParam);

  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return apiError('Invalid surah number', 400);
  }

  if (
    !(await checkRateLimit(`audio-surah:${getClientIp(request)}`, RATE_LIMIT))
  ) {
    return apiRateLimited();
  }

  const { reciters } = await getPublicReciters();
  const reciter = reciters.find((r) => r.id === reciterId);
  if (!reciter?.surahUrl) {
    return apiError('Reciter has no full-surah audio source', 404);
  }

  const upstreamUrl = buildSurahAudioUrl(reciter.surahUrl, surahNumber);
  if (!upstreamUrl) {
    return apiError('Reciter has no full-surah audio source', 404);
  }

  const result = await fetchStreamWithFailover([upstreamUrl], {
    timeoutMs: UPSTREAM_TIMEOUT_MS,
    retries: 1,
    range: request.headers.get('range'),
    signal: request.signal,
    redirectPolicy: {
      maxRedirects: MAX_REDIRECTS,
      isAllowed: isAllowedSurahAudioUrl,
    },
  });

  if (!result || !result.body) {
    if (request.signal.aborted) {
      return new NextResponse(null, { status: 499 });
    }
    log.warn('full-surah upstream failed', { reciter: reciterId, surahNumber });
    return apiError('Full-surah audio source unavailable', 502);
  }

  // Only serve real audio: an HTML/JS error page must never be cached and
  // played as a recitation.
  if (!result.contentType.toLowerCase().startsWith('audio/')) {
    void result.body.cancel().catch(() => {});
    log.warn('non-audio upstream content', {
      reciter: reciterId,
      surahNumber,
      contentType: result.contentType,
    });
    return apiError('Upstream returned non-audio content', 502);
  }

  const headers: Record<string, string> = {
    'Content-Type': result.contentType,
    // The underlying file for a reciter/surah is immutable in practice; keep
    // a one-hour CDN cache and revalidate in the background.
    'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
    'Accept-Ranges': result.acceptRanges || 'bytes',
  };
  if (result.contentLength !== null && !Number.isNaN(result.contentLength)) {
    headers['Content-Length'] = String(result.contentLength);
  }
  if (result.contentRange) headers['Content-Range'] = result.contentRange;

  return new NextResponse(result.body, { status: result.status, headers });
}
