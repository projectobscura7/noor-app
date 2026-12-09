/**
 * GET /api/quran/wordbyword/[id] — validation, pagination, language
 * normalization, cache headers and upstream failure mapping.
 *
 * `@/lib/kv` is mocked so the producer runs without Redis; the rate limiter
 * falls back to its in-process implementation (`kvEnabled: false`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { jsonResponse } from './test-db-mock';

const h = vi.hoisted(() => ({
  getCachedJson: vi.fn(),
  setCachedJson: vi.fn(async (_key?: string, _value?: unknown, _ttl?: number): Promise<void> => undefined),
}));

vi.mock('@/lib/kv', () => ({
  getCachedJson: h.getCachedJson,
  setCachedJson: h.setCachedJson,
  cachedJson: async <T,>(key: string, ttl: number, producer: () => Promise<T>): Promise<T> => {
    void ttl;
    const cached = await h.getCachedJson(key);
    if (cached !== null) return cached as T;
    const value = await producer();
    await h.setCachedJson(key, value, ttl);
    return value;
  },
  kvEnabled: () => false,
  incrWithWindow: vi.fn(async () => null),
}));

import { GET } from '@/app/api/quran/wordbyword/[id]/route';
import { checkRateLimit } from '@/lib/rate-limit';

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

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

const ENGLISH_VERSE = {
  verse_number: 1,
  verse_key: '1:1',
  words: [
    {
      char_type_name: 'word',
      text_uthmani: 'بِسْمِ',
      translation: { text: 'In the name', language_name: 'English' },
      transliteration: { text: 'Bismi' },
    },
    {
      char_type_name: 'end',
      text_uthmani: '١',
      translation: { text: '', language_name: 'English' },
      transliteration: { text: '' },
    },
  ],
};

const SECOND_VERSE = {
  verse_number: 2,
  words: [
    {
      char_type_name: 'word',
      text_uthmani: 'اللَّهِ',
      translation: { text: 'of Allah', language_name: 'English' },
      transliteration: { text: 'Allahi' },
    },
  ],
};

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
  h.getCachedJson.mockReset().mockResolvedValue(null);
  h.setCachedJson.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/quran/wordbyword/[id]', () => {
  it('rejects surah numbers outside 1–114 without fetching', async () => {
    for (const id of ['0', '115', 'abc', '1.5']) {
      const res = await GET(req(`/api/quran/wordbyword/${id}`), params(id));
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('serves a cached payload without touching upstream', async () => {
    const cached = {
      surahNumber: 1,
      language: 'en',
      fallbackToEnglish: false,
      ayahs: [],
    };
    h.getCachedJson.mockResolvedValue(cached);

    const res = await GET(req('/api/quran/wordbyword/1'), params('1'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(cached);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(h.getCachedJson).toHaveBeenCalledWith('wordbyword:v2:1:en');
  });

  it('fetches every page, normalizes the language and maps the words', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      const page = url.searchParams.get('page');
      return jsonResponse({
        verses: page === '1' ? [ENGLISH_VERSE] : [SECOND_VERSE],
        pagination: { total_pages: 2 },
      });
    });

    const res = await GET(req('/api/quran/wordbyword/1?lang=ur'), params('1'));

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      surahNumber: number;
      language: string;
      fallbackToEnglish: boolean;
      ayahs: Array<{ numberInSurah: number; words: Array<{ translation: string; transliteration: string }> }>;
    };
    expect(body.surahNumber).toBe(1);
    expect(body.language).toBe('ur');
    expect(body.fallbackToEnglish).toBe(true);
    expect(body.ayahs.map((ayah) => ayah.numberInSurah)).toEqual([1, 2]);
    expect(body.ayahs[0].words).toHaveLength(1); // end marker dropped
    expect(body.ayahs[0].words[0]).toMatchObject({
      translation: 'In the name',
      transliteration: 'Bismi',
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(firstUrl.searchParams.get('words')).toBe('true');
    expect(firstUrl.searchParams.get('word_fields')).toContain('transliteration');
    expect(firstUrl.searchParams.get('language')).toBe('ur');
    expect(firstUrl.searchParams.get('per_page')).toBe('50');
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
    expect(h.setCachedJson).toHaveBeenCalledWith(
      'wordbyword:v2:1:ur',
      expect.any(Object),
      86400
    );
  });

  it('maps unsupported legacy languages to English before fetching', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ verses: [ENGLISH_VERSE], pagination: { total_pages: 1 } }));

    const res = await GET(req('/api/quran/wordbyword/1?lang=fr.hamidullah'), params('1'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.language).toBe('en');
    expect(body.fallbackToEnglish).toBe(false);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('language')).toBe('en');
  });

  it('returns 502 when the upstream fails or returns an empty body', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, { status: 503 }));
    const failed = await GET(req('/api/quran/wordbyword/1'), params('1'));
    expect(failed.status).toBe(502);

    fetchMock.mockResolvedValueOnce(
      jsonResponse({ verses: [], pagination: { total_pages: 1 } })
    );
    const empty = await GET(req('/api/quran/wordbyword/2'), params('2'));
    expect(empty.status).toBe(502);
  });

  it('returns 499 when the client aborts the request', async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(async () => {
      controller.abort();
      throw new DOMException('Aborted', 'AbortError');
    });
    const request = new NextRequest('http://localhost:3000/api/quran/wordbyword/1', {
      signal: controller.signal,
      headers: { 'x-forwarded-for': freshIp() },
    });

    const res = await GET(request, params('1'));
    expect(res.status).toBe(499);
  });

  it('rate-limits to 120 requests per minute per IP', async () => {
    const ip = '203.0.113.42';
    for (let i = 0; i < 120; i++) {
      await checkRateLimit(`wordbyword:${ip}`, { limit: 120, windowMs: 60_000 });
    }
    fetchMock.mockResolvedValue(jsonResponse({ verses: [ENGLISH_VERSE], pagination: { total_pages: 1 } }));

    const res = await GET(req('/api/quran/wordbyword/1', ip), params('1'));

    expect(res.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
