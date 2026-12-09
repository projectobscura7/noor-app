/**
 * GET /api/quran/audio/surah/[reciter]/[surah] — template substitution,
 * streaming, redirect allowlisting and error mapping.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  getPublicReciters: vi.fn(),
}));

vi.mock('@/lib/reciter-catalog', () => ({
  getPublicReciters: h.getPublicReciters,
}));

vi.mock('@/lib/kv', () => ({
  kvEnabled: () => false,
  incrWithWindow: vi.fn(async () => null),
  getCachedJson: vi.fn(async () => null),
  setCachedJson: vi.fn(async () => undefined),
  cachedJson: vi.fn(),
}));

import { GET } from '@/app/api/quran/audio/surah/[reciter]/[surah]/route';
import { checkRateLimit } from '@/lib/rate-limit';
import type { Reciter } from '@/lib/quran-types';

const TEMPLATE =
  'https://cdn.islamic.network/quran/audio-surah/128/stream.test/{surah}.mp3';

const STREAM_RECITER: Reciter = {
  id: 'stream.test',
  name: 'Streaming Reciter',
  nameArabic: 'قارئ',
  style: 'Murattal',
  surahUrl: TEMPLATE,
};

let fetchMock: ReturnType<typeof vi.fn>;
let ipSequence = 0;

function freshIp(): string {
  ipSequence += 1;
  return `198.51.100.${ipSequence}`;
}

function req(path: string, ip = freshIp(), range?: string): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: {
      'x-forwarded-for': ip,
      ...(range ? { range } : {}),
    },
  });
}

function params(reciter = 'stream.test', surah = '2') {
  return { params: Promise.resolve({ reciter, surah }) };
}

function audioResponse(
  body: ArrayBuffer = new Uint8Array([1, 2, 3]).buffer as ArrayBuffer,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(body, {
    status,
    headers: {
      'Content-Type': 'audio/mpeg',
      'Content-Length': String(body.byteLength),
      'Accept-Ranges': 'bytes',
      ...extraHeaders,
    },
  });
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  h.getPublicReciters.mockReset().mockResolvedValue({
    reciters: [STREAM_RECITER],
    source: 'db',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/quran/audio/surah/[reciter]/[surah]', () => {
  it('rejects invalid surah numbers before doing any work', async () => {
    for (const surah of ['0', '115', 'abc', '1.5']) {
      const res = await GET(req(`/api/quran/audio/surah/stream.test/${surah}`), params('stream.test', surah));
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.getPublicReciters).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown reciter or one without a template', async () => {
    h.getPublicReciters.mockResolvedValue({
      reciters: [
        STREAM_RECITER,
        { ...STREAM_RECITER, id: 'plain.test', surahUrl: undefined },
      ],
      source: 'db',
    });

    const unknown = await GET(req('/api/quran/audio/surah/ghost/1'), params('ghost', '1'));
    expect(unknown.status).toBe(404);

    const plain = await GET(req('/api/quran/audio/surah/plain.test/1'), params('plain.test', '1'));
    expect(plain.status).toBe(404);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('substitutes the padded surah and streams audio with Range forwarding', async () => {
    fetchMock.mockResolvedValueOnce(
      audioResponse(new Uint8Array([1, 2, 3]).buffer as ArrayBuffer, 206, {
        'Content-Range': 'bytes 0-2/10',
      })
    );

    const res = await GET(
      req('/api/quran/audio/surah/stream.test/2', freshIp(), 'bytes=0-2'),
      params()
    );

    expect(res.status).toBe(206);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('content-range')).toBe('bytes 0-2/10');
    expect(res.headers.get('cache-control')).toContain('max-age=3600');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      'https://cdn.islamic.network/quran/audio-surah/128/stream.test/002.mp3'
    );
    expect((init.headers as Record<string, string>).Range).toBe('bytes=0-2');
    expect(init.redirect).toBe('manual');
  });

  it('returns 502 for non-audio upstream content', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response('<html>error</html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    );

    const res = await GET(req('/api/quran/audio/surah/stream.test/1'), params('stream.test', '1'));
    expect(res.status).toBe(502);
  });

  it('returns 502 when every upstream attempt fails', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));

    const res = await GET(req('/api/quran/audio/surah/stream.test/1'), params('stream.test', '1'));
    expect(res.status).toBe(502);
    // retries=1 → two attempts on the single failover URL.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not follow a redirect to a host outside the allowlist', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { Location: 'https://evil.test/a.mp3' } })
    );
    fetchMock.mockRejectedValueOnce(new Error('second attempt should not be reached early'));

    const res = await GET(req('/api/quran/audio/surah/stream.test/1'), params('stream.test', '1'));

    expect(res.status).toBe(502);
    const urls = fetchMock.mock.calls.map((call) => String(call[0]));
    expect(urls.every((url) => !url.includes('evil.test'))).toBe(true);
  });

  it('follows a redirect to an allowlisted host', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { Location: 'https://verses.quran.com/stream.test/001.mp3' },
        })
      )
      .mockResolvedValueOnce(audioResponse());

    const res = await GET(req('/api/quran/audio/surah/stream.test/1'), params('stream.test', '1'));

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toBe(
      'https://verses.quran.com/stream.test/001.mp3'
    );
  });

  it('rate-limits to 30 requests per minute per IP', async () => {
    const ip = '203.0.113.77';
    for (let i = 0; i < 30; i++) {
      await checkRateLimit(`audio-surah:${ip}`, { limit: 30, windowMs: 60_000 });
    }

    const res = await GET(req('/api/quran/audio/surah/stream.test/1', ip), params('stream.test', '1'));

    expect(res.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.getPublicReciters).not.toHaveBeenCalled();
  });
});
