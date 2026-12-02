/**
 * GET /api/ebooks/[id]/stream — local range streaming and the external PDF
 * proxy (allowlist, redirects, upstream error mapping).
 *
 * Filesystem, DB, allowlist and fetch are mocked; the handler's validation,
 * range parser and header contracts run for real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  isDbAvailable: vi.fn(async () => true),
  findUnique: vi.fn(),
  isAllowedEbookUrl: vi.fn(() => true),
  createReadStream: vi.fn(() => ({ fake: 'node-stream' })),
  stat: vi.fn(async () => ({ size: 1000 })),
  toWeb: vi.fn(() => new ReadableStream()),
  logError: vi.fn(),
  logWarn: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  isDbAvailable: h.isDbAvailable,
  db: { ebook: { findUnique: h.findUnique } },
}));
vi.mock('@/lib/url-allowlist', () => ({ isAllowedEbookUrl: h.isAllowedEbookUrl }));
vi.mock('fs', () => ({ createReadStream: h.createReadStream }));
vi.mock('fs/promises', () => ({ stat: h.stat }));
vi.mock('stream', () => ({ Readable: { toWeb: h.toWeb } }));
vi.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: h.logError, warn: h.logWarn, info: vi.fn() }),
}));

import { GET, OPTIONS } from '@/app/api/ebooks/[id]/stream/route';

let fetchMock: ReturnType<typeof vi.fn>;
let ipSequence = 0;

function freshIp(): string {
  ipSequence += 1;
  return `192.0.2.${ipSequence}`;
}

function req(
  id: string,
  headers: Record<string, string> = {},
  ip = freshIp()
): NextRequest {
  return new NextRequest(`http://localhost:3000/api/ebooks/${id}/stream`, {
    headers: { 'x-forwarded-for': ip, ...headers },
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

const localBook = {
  id: 'book-1',
  title: 'Book',
  fileName: 'book.pdf',
  fileUrl: '/ebooks/book.pdf',
  mimeType: 'application/pdf',
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  h.isDbAvailable.mockReset().mockResolvedValue(true);
  h.findUnique.mockReset().mockResolvedValue(null);
  h.isAllowedEbookUrl.mockReset().mockReturnValue(true);
  h.createReadStream.mockReset().mockReturnValue({ fake: 'node-stream' });
  h.stat.mockReset().mockResolvedValue({ size: 1000 });
  h.toWeb.mockReset().mockReturnValue(new ReadableStream());
  h.logError.mockReset();
  h.logWarn.mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('OPTIONS', () => {
  it('advertises range support with a 204', async () => {
    const res = await OPTIONS();
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-headers')).toBe('Range');
    expect(res.headers.get('access-control-allow-methods')).toBe('GET, HEAD, OPTIONS');
  });
});

describe('validation', () => {
  it('rejects empty and over-long ids', async () => {
    expect((await GET(req(''), params(''))).status).toBe(400);
    expect((await GET(req('x'.repeat(65)), params('x'.repeat(65)))).status).toBe(400);
    expect(h.findUnique).not.toHaveBeenCalled();
  });

  it('rate-limits at 60 per minute per client', async () => {
    const ip = freshIp();
    for (let i = 0; i < 60; i++) {
      const res = await GET(req('missing', {}, ip), params('missing'));
      expect(res.status).toBe(404);
    }
    const limited = await GET(req('missing', {}, ip), params('missing'));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: 'Too many requests' });
  });
});

describe('lookup', () => {
  it('returns 404 for an unknown id when the DB is unavailable', async () => {
    h.isDbAvailable.mockResolvedValue(false);
    const res = await GET(req('missing'), params('missing'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Not found' });
  });

  it('falls back to the static catalog when the DB query fails', async () => {
    h.findUnique.mockRejectedValue(new Error('db down'));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1]), { status: 200 }));
    // A static external book from src/lib/ebooks-static.ts.
    const res = await GET(req('seed-riyadh-as-saliheen'), params('seed-riyadh-as-saliheen'));
    expect(h.logError).toHaveBeenCalled();
    expect(res.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toContain('archive.org/download/riyad-us-saliheen-pdf');
  });

  it('returns 404 for a static row without a file URL', async () => {
    h.isDbAvailable.mockResolvedValue(false);
    const res = await GET(req('seed-az-islam-essentials'), params('seed-az-islam-essentials'));
    expect(res.status).toBe(404);
  });
});

describe('local file streaming', () => {
  beforeEach(() => {
    h.findUnique.mockResolvedValue(localBook);
  });

  it('streams the whole file with range-advertisement headers', async () => {
    const res = await GET(req('book-1'), params('book-1'));

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-length')).toBe('1000');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-range')).toBeNull();
    expect(h.createReadStream).toHaveBeenCalledWith(
      expect.stringMatching(/public[\\/]ebooks[\\/]book\.pdf$/),
      { start: 0, end: 999 }
    );
    expect(h.toWeb).toHaveBeenCalled();
  });

  it('serves a closed byte range as 206', async () => {
    const res = await GET(req('book-1', { range: 'bytes=0-99' }), params('book-1'));
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 0-99/1000');
    expect(res.headers.get('content-length')).toBe('100');
    expect(h.createReadStream).toHaveBeenCalledWith(expect.any(String), { start: 0, end: 99 });
  });

  it('serves an open-ended range to the end of the file', async () => {
    const res = await GET(req('book-1', { range: 'bytes=500-' }), params('book-1'));
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 500-999/1000');
    expect(h.createReadStream).toHaveBeenCalledWith(expect.any(String), { start: 500, end: 999 });
  });

  it('serves a suffix range from the end of the file', async () => {
    const res = await GET(req('book-1', { range: 'bytes=-100' }), params('book-1'));
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 900-999/1000');
  });

  it('clamps a suffix larger than the file to the whole file', async () => {
    const res = await GET(req('book-1', { range: 'bytes=-5000' }), params('book-1'));
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 0-999/1000');
  });

  it.each([
    ['multi-range', 'bytes=0-1,5-6'],
    ['malformed', 'bytes=abc'],
    ['empty', 'bytes=-'],
    ['zero suffix', 'bytes=-0'],
    ['inverted', 'bytes=500-100'],
    ['past the end', 'bytes=1000-'],
  ])('returns 416 for a %s range', async (_label, range) => {
    const res = await GET(req('book-1', { range }), params('book-1'));
    expect(res.status).toBe(416);
    expect(res.headers.get('content-range')).toBe('bytes */1000');
    expect(h.createReadStream).not.toHaveBeenCalled();
  });

  it('rejects a stored path outside public/', async () => {
    h.findUnique.mockResolvedValue({ ...localBook, fileUrl: '../../etc/passwd' });
    const res = await GET(req('book-1'), params('book-1'));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid stored path' });
  });

  it('returns 500 when the local file cannot be read', async () => {
    h.stat.mockRejectedValue(new Error('ENOENT'));
    const res = await GET(req('book-1'), params('book-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'File not readable' });
    expect(h.logError).toHaveBeenCalled();
  });
});

describe('external proxy', () => {
  const remoteBook = {
    ...localBook,
    id: 'remote-1',
    fileUrl: 'https://archive.org/download/book/book.pdf',
    mimeType: 'application/pdf',
  };

  beforeEach(() => {
    h.findUnique.mockResolvedValue(remoteBook);
  });

  it('refuses a disallowed URL without fetching', async () => {
    h.isAllowedEbookUrl.mockReturnValue(false);
    const res = await GET(req('remote-1'), params('remote-1'));
    expect(res.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('proxies the upstream body and response headers', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-length': '3', 'content-type': 'application/pdf' },
      })
    );

    const res = await GET(req('remote-1', { range: 'bytes=0-2' }), params('remote-1'));

    expect(res.status).toBe(200);
    expect(res.headers.get('content-length')).toBe('3');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(remoteBook.fileUrl);
    expect(init.redirect).toBe('manual');
    expect(init.headers.Range).toBe('bytes=0-2');
  });

  it('follows a redirect after re-checking the allowlist', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/next.pdf' } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { status: 200 }));

    const res = await GET(req('remote-1'), params('remote-1'));

    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe('https://archive.org/next.pdf');
    expect(h.isAllowedEbookUrl).toHaveBeenCalledTimes(2);
  });

  it('rejects a redirect without a location', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 302 }));
    const res = await GET(req('remote-1'), params('remote-1'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Upstream redirect without location' });
  });

  it('gives up after the redirect hop limit', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 302, headers: { location: '/loop' } }));
    const res = await GET(req('remote-1'), params('remote-1'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Upstream 302' });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('maps an upstream error status to 502', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const res = await GET(req('remote-1'), params('remote-1'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Upstream 404' });
  });

  it('passes a 206 response through', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(new Uint8Array([1]), {
        status: 206,
        headers: { 'content-range': 'bytes 0-0/10', 'content-length': '1' },
      })
    );
    const res = await GET(req('remote-1', { range: 'bytes=0-0' }), params('remote-1'));
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 0-0/10');
  });

  it('returns 502 when the upstream has no body', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 200 }));
    const res = await GET(req('remote-1'), params('remote-1'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: 'Upstream returned no body' });
  });

  it('maps an abort to 504 and a network error to 502', async () => {
    const abort = new Error('aborted');
    abort.name = 'AbortError';
    fetchMock.mockRejectedValueOnce(abort);
    expect((await GET(req('remote-1'), params('remote-1'))).status).toBe(504);

    fetchMock.mockRejectedValueOnce(new Error('dns'));
    const failed = await GET(req('remote-1'), params('remote-1'));
    expect(failed.status).toBe(502);
    expect(await failed.json()).toEqual({ error: 'Fetch failed' });
  });
});
