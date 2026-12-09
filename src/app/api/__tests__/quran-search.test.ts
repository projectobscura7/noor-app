/**
 * GET /api/quran/search — validation, edition selection, shared cache and
 * upstream failure mapping.
 *
 * The upstream serves a single global search (no per-edition endpoint), so the
 * route must pick the app's preferred edition and drop tafsir/duplicate rows.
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

interface Match {
  number: number;
  numberInSurah: number;
  text: string;
  surah: { number: number; name: string; englishName: string };
  edition: { identifier: string; language: string; type: string };
}

function match(
  surah: number,
  ayah: number,
  edition: string,
  language = 'en',
  type = 'translation'
): Match {
  return {
    number: surah * 1000 + ayah,
    numberInSurah: ayah,
    text: `${edition} ${surah}:${ayah}`,
    surah: { number: surah, name: `سورة ${surah}`, englishName: `Surah ${surah}` },
    edition: { identifier: edition, language, type },
  };
}

function upstream(matches: Match[]): Response {
  return jsonResponse({
    code: 200,
    status: 'OK',
    data: { count: matches.length, matches },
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
    const cached = { code: 200, status: 'OK', data: { count: 1, matches: [match(1, 1, 'en.sahih')] } };
    h.getCachedJson.mockResolvedValue(cached);

    const res = await GET(req('/api/quran/search?q=mercy&lang=ar&size=5'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(cached);
    expect(h.getCachedJson).toHaveBeenCalledWith('quran-search:mercy|ar|5');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('uses the global endpoint, keeps the preferred edition and trims to size', async () => {
    const matches = [
      ...Array.from({ length: 10 }, (_, i) => match(2, i + 1, 'en.sahih')),
      ...Array.from({ length: 5 }, (_, i) => match(3, i + 1, 'en.yusufali')),
    ];
    fetchMock.mockResolvedValueOnce(upstream(matches));

    const res = await GET(req('/api/quran/search?q=Mercy&size=7'));

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      data: { count: number; matches: Match[] };
    };
    // Only en.sahih results, sorted by surah/ayah; the full edition count is
    // reported even though the payload is trimmed.
    expect(body.data.count).toBe(10);
    expect(body.data.matches).toHaveLength(7);
    expect(body.data.matches.every((m) => m.edition.identifier === 'en.sahih')).toBe(true);
    expect(body.data.matches[0]).toMatchObject({ surah: { number: 2 }, numberInSurah: 1 });

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.alquran.cloud/v1/search/Mercy',
      expect.objectContaining({ next: { revalidate: 300 }, headers: { Accept: 'application/json' } })
    );
    expect(h.setCachedJson).toHaveBeenCalledWith(
      'quran-search:Mercy|en|7',
      expect.objectContaining({ code: 200 }),
      300
    );
  });

  it('falls back to another English translation when the preferred one has no hits', async () => {
    fetchMock.mockResolvedValueOnce(
      upstream([match(4, 2, 'en.asad'), match(4, 1, 'en.asad')])
    );

    const res = await GET(req('/api/quran/search?q=mercy&size=5'));
    const body = (await res.json()) as { data: { count: number; matches: Match[] } };

    expect(body.data.count).toBe(2);
    expect(body.data.matches.map((m) => m.numberInSurah)).toEqual([1, 2]);
    expect(body.data.matches[0].edition.identifier).toBe('en.asad');
  });

  it('selects Arabic Quran text (never tafsir) and clamps the page size', async () => {
    const matches = [
      ...Array.from({ length: 60 }, (_, i) => match(2, (i % 286) + 1, 'quran-simple', 'ar', 'quran')),
      ...Array.from({ length: 10 }, (_, i) => match(2, i + 1, 'ar.qurtubi', 'ar', 'tafsir')),
    ];
    fetchMock.mockImplementation(async () => upstream(matches));

    const arabic = await GET(req('/api/quran/search?q=رحمة&lang=ar&size=999'));
    const body = (await arabic.json()) as { data: { count: number; matches: Match[] } };
    expect(body.data.matches).toHaveLength(50);
    expect(body.data.count).toBe(60);
    expect(body.data.matches.every((m) => m.edition.identifier === 'quran-simple')).toBe(true);
    expect(fetchMock.mock.calls[0][0]).toBe(
      `https://api.alquran.cloud/v1/search/${encodeURIComponent('رحمة')}`
    );

    // `size=0` and non-numeric sizes fall back to 20; negative clamps to 1.
    fetchMock.mockClear();
    h.getCachedJson.mockReset().mockResolvedValue(null);
    const zero = await GET(req('/api/quran/search?q=test&lang=ar&size=0'));
    expect(((await zero.json()) as { data: { matches: unknown[] } }).data.matches).toHaveLength(20);

    h.getCachedJson.mockReset().mockResolvedValue(null);
    const negative = await GET(req('/api/quran/search?q=test&lang=ar&size=-5'));
    expect(((await negative.json()) as { data: { matches: unknown[] } }).data.matches).toHaveLength(1);
  });

  it('dedupes verses across fallback editions', async () => {
    fetchMock.mockResolvedValueOnce(
      upstream([
        match(2, 255, 'en.asad'),
        match(2, 255, 'en.arberry'),
        match(2, 1, 'en.asad'),
      ])
    );

    const res = await GET(req('/api/quran/search?q=mercy&size=10'));
    const body = (await res.json()) as { data: { count: number; matches: Match[] } };

    expect(body.data.count).toBe(2);
    expect(body.data.matches.map((m) => `${m.surah.number}:${m.numberInSurah}`)).toEqual([
      '2:1',
      '2:255',
    ]);
  });

  it('treats an upstream 404 as an empty result and caches it', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ code: 404, status: 'NOT FOUND', data: 'Nothing matching your search was found..' }, { status: 404 })
    );

    const res = await GET(req('/api/quran/search?q=zzzz'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 200, status: 'OK', data: { count: 0, matches: [] } });
    expect(h.setCachedJson).toHaveBeenCalledWith(
      'quran-search:zzzz|en|20',
      expect.objectContaining({ code: 200 }),
      300
    );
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

  it('normalizes a body without matches to an empty result and caches it', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ code: 200, status: 'OK', data: {} }));

    const res = await GET(req('/api/quran/search?q=mercy'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ code: 200, status: 'OK', data: { count: 0, matches: [] } });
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
