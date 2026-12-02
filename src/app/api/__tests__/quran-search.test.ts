/**
 * GET /api/quran/search — validation, shared cache, upstream failure mapping.
 *
 * `@/lib/kv` is mocked (including the limiter's `kvEnabled`, which the route's
 * rate limiter imports), and `fetch` is stubbed per test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { jsonResponse } from './test-db-mock';

const h = vi.hoisted(() => ({
  getCachedJson: vi.fn(),
  setCachedJson: vi.fn(async () => undefined),
}));

vi.mock('@/lib/kv', () => ({
  getCachedJson: h.getCachedJson,
  setCachedJson: h.setCachedJson,
  kvEnabled: () => false,
  incrWithWindow: vi.fn(async () => null),
}));

import { GET } from '@/app/api/quran/search/route';

let fetchMock: ReturnType<typeof vi.fn>;
let ipSequence = 0;

function freshIp(): string {
  ipSequence += 1;
  return `198.51.100.${ipSequence}`;
}

function req(path: string, ip = freshIp()): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: { 'x-forwarded-for': ip },
  });
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  h.getCachedJson.mockReset().mockResolvedValue(null);
  h.setCachedJson.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/quran/search', () => {
  it('returns an empty result for a missing query without touching upstream', async () => {
    const res = await GET(req('/api/quran/search'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 200, status: 'OK', data: [] });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.getCachedJson).not.toHaveBeenCalled();
  });

  it('serves a cached result without calling upstream', async () => {
    const cached = { code: 200, status: 'OK', data: { matches: [{ number: 1 }] } };
    h.getCachedJson.mockResolvedValue(cached);

    const res = await GET(req('/api/quran/search?q=mercy&lang=ar&size=5'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(cached);
    expect(h.getCachedJson).toHaveBeenCalledWith('quran-search:mercy|ar|5');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fetches, trims matches to the requested size and caches the response', async () => {
    const matches = Array.from({ length: 30 }, (_, i) => ({ number: i + 1 }));
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 200, status: 'OK', data: { matches } }));

    const res = await GET(req('/api/quran/search?q=Mercy&size=7'));

    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: { matches: unknown[] } };
    expect(body.data.matches).toHaveLength(7);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.alquran.cloud/v1/search/Mercy/en.sahih',
      expect.objectContaining({ next: { revalidate: 300 }, headers: { Accept: 'application/json' } })
    );
    expect(h.setCachedJson).toHaveBeenCalledWith(
      'quran-search:Mercy|en|7',
      expect.objectContaining({ code: 200 }),
      300
    );
  });

  it('uses the Arabic edition and clamps the page size', async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse({ code: 200, status: 'OK', data: { matches: Array.from({ length: 60 }, () => ({})) } })
    );

    const arabic = await GET(req('/api/quran/search?q=رحمة&lang=ar&size=999'));
    expect(((await arabic.json()) as { data: { matches: unknown[] } }).data.matches).toHaveLength(50);
    expect(fetchMock.mock.calls[0][0]).toContain('/quran-uthmani');

    // `size=0` and non-numeric sizes fall back to 20; negative clamps to 1.
    fetchMock.mockClear();
    h.getCachedJson.mockReset().mockResolvedValue(null);
    const zero = await GET(req('/api/quran/search?q=test&size=0'));
    expect(((await zero.json()) as { data: { matches: unknown[] } }).data.matches).toHaveLength(20);

    h.getCachedJson.mockReset().mockResolvedValue(null);
    const negative = await GET(req('/api/quran/search?q=test&size=-5'));
    expect(((await negative.json()) as { data: { matches: unknown[] } }).data.matches).toHaveLength(1);
  });

  it('maps an upstream HTTP error to a 502 without caching', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 503 }));

    const res = await GET(req('/api/quran/search?q=mercy'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: 503, status: 'Error' });
    expect(h.setCachedJson).not.toHaveBeenCalled();
  });

  it('maps an upstream body error to a 502 without caching', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 500, status: 'Error' }));

    const res = await GET(req('/api/quran/search?q=mercy'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: 500, status: 'Error' });
    expect(h.setCachedJson).not.toHaveBeenCalled();
  });

  it('maps a network failure to a 502', async () => {
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    const res = await GET(req('/api/quran/search?q=mercy'));
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ code: 500, status: 'Error' });
  });

  it('returns a body without matches untouched and caches it', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 200, status: 'OK', data: {} }));

    const res = await GET(req('/api/quran/search?q=mercy'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 200, status: 'OK', data: {} });
    expect(h.setCachedJson).toHaveBeenCalledTimes(1);
  });

  it('rate-limits at 30 requests per minute per client', async () => {
    const ip = freshIp();
    for (let i = 0; i < 30; i++) {
      const res = await GET(req('/api/quran/search', ip));
      expect(res.status).toBe(200);
    }
    const limited = await GET(req('/api/quran/search?q=mercy', ip));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toEqual({ error: 'Too many requests' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
