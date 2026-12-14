/**
 * Public API route integration tests (Phase D5, docs/BACKEND-AUDIT.md §10).
 *
 * Every public route handler is imported and executed directly with a mocked
 * `@/lib/db` and mocked `fetch`, so the full request pipeline runs for real:
 * path/query validation → handler logic → status code + response shape.
 *
 * These tests are the contract the frontend depends on. They are complementary
 * to the unit tests in `src/lib/__tests__/` (sanitizers, rate limiter, tokens).
 */
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { jsonResponse, binaryResponse } from './test-db-mock';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

// Anonymous data rows are owned by a signed device id (no cookie access in
// unit tests). Keep the real contract: signed-in user wins, anonymous callers
// get a stable id.
vi.mock('@/lib/anon-id', () => ({
  resolveDataOwner: async (userId: string | null) =>
    userId ? { userId, anonymousId: null } : { userId: null, anonymousId: 'anon-test-id' },
  getOrCreateAnonymousId: async () => 'anon-test-id',
  ANON_COOKIE_NAME: 'noor_anon',
}));

vi.mock('@/lib/seed-helpers', () => ({
  ensureEditions: vi.fn(async () => undefined),
  ensureVersePool: vi.fn(async () => undefined),
}));

import { GET as healthGet } from '@/app/api/health/route';
import { GET as setupScriptGet } from '@/app/api/setup-script/route';
import { GET as surahListGet } from '@/app/api/quran/surah/route';
import { GET as surahDetailGet } from '@/app/api/quran/surah/[id]/route';
import { GET as searchGet } from '@/app/api/quran/search/route';
import { GET as tafsirGet } from '@/app/api/quran/tafsir/[id]/route';
import { GET as tajweedGet } from '@/app/api/quran/tajweed/[id]/route';
import { GET as wordByWordGet } from '@/app/api/quran/wordbyword/[id]/route';
import { GET as audioGet } from '@/app/api/quran/audio/[reciter]/[ayah]/route';
import { GET as everyayahGet } from '@/app/api/quran/audio/everyayah/[folder]/[file]/route';
import { GET as prayerTimesGet } from '@/app/api/prayer-times/route';
import { GET as ebooksGet, POST as ebooksPost } from '@/app/api/ebooks/route';
import { GET as ebookDownloadGet } from '@/app/api/ebooks/[id]/download/route';
import { GET as ebookStreamGet } from '@/app/api/ebooks/[id]/stream/route';
import { GET as downloadZipGet } from '@/app/api/download-zip/route';
import { GET as dhikrGet, POST as dhikrPost } from '@/app/api/dhikr/route';
import { GET as bookmarksGet, POST as bookmarksPost, DELETE as bookmarksDelete } from '@/app/api/bookmarks/route';
import { GET as collectionsGet, POST as collectionsPost, DELETE as collectionsDelete } from '@/app/api/collections/route';
import { GET as progressGet, POST as progressPost } from '@/app/api/progress/route';
import { GET as prayerLogGet, POST as prayerLogPost } from '@/app/api/prayer-log/route';
import { GET as editionsGet } from '@/app/api/editions/route';
import { GET as verseGet } from '@/app/api/verse-of-the-day/route';
import { POST as registerPost } from '@/app/api/auth/register/route';
import { db } from '@/lib/db';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';

const mockedDb = db as unknown as {
  user: { findUnique: Mock; update: Mock };
  emailVerificationToken: { create: Mock; deleteMany: Mock };
};

/** Minimal request builder (absolute URL is required by the handlers). */
type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, init);
}

function postJson(path: string, body: unknown): NextRequest {
  return req(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('health + disabled routes', () => {
  it('GET /api/health reports database + cache state', async () => {
    const res = await healthGet(req('/api/health'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.database.ok).toBe(true);
    expect(body.cache.shared).toBe(false); // no Redis in tests
    expect(body.rateLimit).toBe('memory');
    expect(body.storage).toEqual({ driver: 'local', ready: true });
  });

  it('GET /api/setup-script is permanently disabled', async () => {
    const res = await setupScriptGet();
    expect(res.status).toBe(404);
  });
});

describe('quran proxy routes', () => {
  it('GET /api/quran/surah validates the allowlist before proxying', async () => {
    const fetchMock = vi.fn(async () => jsonResponse({ code: 200, status: 'OK', data: [] }));
    vi.stubGlobal('fetch', fetchMock);

    const ok = await surahListGet(req('/api/quran/surah?path=surah'));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toContain('s-maxage');

    expect((await surahListGet(req('/api/quran/surah'))).status).toBe(400);
    expect((await surahListGet(req('/api/quran/surah?path=../../etc/passwd'))).status).toBe(400);
    expect((await surahListGet(req('/api/quran/surah?path=http://evil.com'))).status).toBe(400);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // The offline Arabic-text download fetches each surah of this core edition;
    // it has no language-code prefix and used to be rejected with 400.
    const uthmani = await surahListGet(
      req('/api/quran/surah?path=surah%2F1%2Fquran-uthmani')
    );
    expect(uthmani.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('GET /api/quran/surah/[id] merges arabic + translation payloads', async () => {
    const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
      jsonResponse({
        code: 200,
        status: 'OK',
        data: {
          number: 1,
          name: 'Al-Fatihah',
          ayahs: [
            {
              numberInSurah: 1,
              text: String(url).includes('en.sahih') ? 'translation' : 'arabic',
            },
          ],
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await surahDetailGet(req('/api/quran/surah/1?translations=en.sahih'), {
      params: Promise.resolve({ id: '1' }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.data.number).toBe(1);
    expect(body.translations).toHaveLength(1);
    expect(body.translation.ayahs[0].text).toBe('translation');
    expect(res.headers.get('cache-control')).toContain('s-maxage');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(
      fetchMock.mock.calls.every(
        ([, init]) => (init as RequestInit | undefined)?.cache === 'no-store'
      )
    ).toBe(true);

    // The complete payload is cached in-process, so a repeat costs no upstream.
    const cached = await surahDetailGet(req('/api/quran/surah/1?translations=en.sahih'), {
      params: Promise.resolve({ id: '1' }),
    });
    expect(cached.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('GET /api/quran/surah/[id] rejects upstream 200 error bodies without caching them', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse({ code: 404, status: 'Not Found', data: null })
    );
    vi.stubGlobal('fetch', fetchMock);

    const missing = await surahDetailGet(req('/api/quran/surah/2?translations=en.sahih'), {
      params: Promise.resolve({ id: '2' }),
    });
    expect(missing.status).toBe(404);

    fetchMock.mockImplementation(async () =>
      jsonResponse({ code: 500, status: 'Error', data: null })
    );
    const failed = await surahDetailGet(req('/api/quran/surah/3?translations=en.sahih'), {
      params: Promise.resolve({ id: '3' }),
    });
    expect(failed.status).toBe(502);

    // Invalid payloads are never cached: the second request hits upstream again.
    await surahDetailGet(req('/api/quran/surah/3?translations=en.sahih'), {
      params: Promise.resolve({ id: '3' }),
    });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('GET /api/quran/surah/[id] returns partial translations uncached', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes('en.yusufali')) {
        return jsonResponse({ code: 500, status: 'Error', data: null });
      }
      return jsonResponse({
        code: 200,
        status: 'OK',
        data: {
          number: 4,
          name: 'An-Nisa',
          ayahs: [{ numberInSurah: 1, text: 'ayah' }],
        },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await surahDetailGet(
      req('/api/quran/surah/4?translations=en.sahih,en.yusufali'),
      { params: Promise.resolve({ id: '4' }) }
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.translations.map((translation: { id: string }) => translation.id)).toEqual([
      'en.sahih',
    ]);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const second = await surahDetailGet(
      req('/api/quran/surah/4?translations=en.sahih,en.yusufali'),
      { params: Promise.resolve({ id: '4' }) }
    );
    expect(second.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(6);
  });

  it('GET /api/quran/surah/[id] rejects ids outside 1–114', async () => {
    for (const id of ['0', '115', '1e3', '../1']) {
      const res = await surahDetailGet(req(`/api/quran/surah/${id}`), {
        params: Promise.resolve({ id }),
      });
      expect(res.status).toBe(400);
    }
  });

  it('GET /api/quran/search returns an empty result without a query', async () => {
    const res = await searchGet(req('/api/quran/search'));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual([]);
  });

  it('GET /api/quran/tafsir/[id] returns the requested ayah or 404', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          code: 200,
          status: 'OK',
          data: { number: 1, name: 'Al-Fatihah', ayahs: [{ numberInSurah: 1, text: 'tafsir' }] },
        })
      )
    );

    const ok = await tafsirGet(req('/api/quran/tafsir/1?ayah=1'), { params: Promise.resolve({ id: '1' }) });
    expect(ok.status).toBe(200);
    expect((await ok.json()).data.ayah.text).toBe('tafsir');

    const missing = await tafsirGet(req('/api/quran/tafsir/1?ayah=7'), { params: Promise.resolve({ id: '1' }) });
    expect(missing.status).toBe(404);
  });

  it('GET /api/quran/tajweed/[id] proxies the upstream payload', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ code: 200, status: 'OK', data: [] })));
    const res = await tajweedGet(req('/api/quran/tajweed/1'), { params: Promise.resolve({ id: '1' }) });
    expect(res.status).toBe(200);
  });

  it('GET /api/quran/wordbyword/[id] validates the surah number', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({
      verses: [{
        verse_number: 1,
        words: [{
          char_type_name: 'word',
          text_uthmani: 'بِسْمِ',
          translation: { text: 'In the name', language_name: 'English' },
          transliteration: { text: 'Bismi' },
        }],
      }],
      pagination: { total_pages: 1 },
    })));
    const ok = await wordByWordGet(req('/api/quran/wordbyword/1'), { params: Promise.resolve({ id: '1' }) });
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.language).toBe('en');
    expect(body.ayahs[0].words[0]).toMatchObject({
      translation: 'In the name',
      transliteration: 'Bismi',
    });
    expect((await wordByWordGet(req('/api/quran/wordbyword/999'), { params: Promise.resolve({ id: '999' }) })).status).toBe(400);
  });
});

describe('audio proxies (streaming, D2)', () => {
  it('GET /api/quran/audio/[reciter]/[ayah] streams bytes and validates input', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => binaryResponse()));

    const ok = await audioGet(req('/api/quran/audio/ar.alafasy/1'), {
      params: Promise.resolve({ reciter: 'ar.alafasy', ayah: '1' }),
    });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('content-type')).toBe('audio/mpeg');
    expect(ok.headers.get('cache-control')).toContain('immutable');

    const badAyah = await audioGet(req('/api/quran/audio/ar.alafasy/7000'), {
      params: Promise.resolve({ reciter: 'ar.alafasy', ayah: '7000' }),
    });
    expect(badAyah.status).toBe(400);

    const badReciter = await audioGet(req('/api/quran/audio/evil/1'), {
      params: Promise.resolve({ reciter: 'evil', ayah: '1' }),
    });
    expect(badReciter.status).toBe(400);

    const badQuality = await audioGet(req('/api/quran/audio/ar.alafasy/1?quality=999'), {
      params: Promise.resolve({ reciter: 'ar.alafasy', ayah: '1' }),
    });
    expect(badQuality.status).toBe(400);
  });

  it('GET /api/quran/audio/[reciter]/[ayah] returns 502 when every CDN fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
    const res = await audioGet(req('/api/quran/audio/ar.alafasy/1'), {
      params: Promise.resolve({ reciter: 'ar.alafasy', ayah: '1' }),
    });
    expect(res.status).toBe(502);
  });

  it('GET /api/quran/audio/everyayah/[folder]/[file] validates format (SSSAAA)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => binaryResponse()));

    const ok = await everyayahGet(req('/api/quran/audio/everyayah/Alafasy_128kbps/001001'), {
      params: Promise.resolve({ folder: 'Alafasy_128kbps', file: '001001' }),
    });
    expect(ok.status).toBe(200);

    const badFile = await everyayahGet(req('/api/quran/audio/everyayah/Alafasy_128kbps/abc'), {
      params: Promise.resolve({ folder: 'Alafasy_128kbps', file: 'abc' }),
    });
    expect(badFile.status).toBe(400);

    const traversal = await everyayahGet(req('/api/quran/audio/everyayah/..%2Fsecret/001001'), {
      params: Promise.resolve({ folder: '../secret', file: '001001' }),
    });
    expect(traversal.status).toBe(400);
  });
});

describe('prayer-times + ebooks', () => {
  it('GET /api/prayer-times normalizes aladhan data and handles upstream failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          code: 200,
          status: 'OK',
          data: {
            timings: { Fajr: '05:00', Sunrise: '06:20', Dhuhr: '12:00', Asr: '15:30', Maghrib: '18:00', Isha: '19:30' },
            date: { hijri: { day: '1', month: { en: 'Rabi' }, year: '1448' } },
            meta: { method: { name: 'MWL' }, timezone: 'UTC' },
          },
        })
      )
    );

    const res = await prayerTimesGet(req('/api/prayer-times?latitude=41.7&longitude=44.8'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.timings.fajr).toBe('5:00 AM');
    expect(body.source).toBe('aladhan');

    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 500 })));
    expect((await prayerTimesGet(req('/api/prayer-times?latitude=1&longitude=2'))).status).toBe(502);
  });

  it('converts the ISO date to Aladhan DD-MM-YYYY format', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      jsonResponse({
        code: 200,
        status: 'OK',
        data: {
          timings: { Fajr: '05:00', Sunrise: '06:20', Dhuhr: '12:00', Asr: '15:30', Maghrib: '18:00', Isha: '19:30' },
          date: { hijri: { day: '1', month: { en: 'Rabi' }, year: '1448' } },
          meta: { method: { name: 'MWL' }, timezone: 'Asia/Baku' },
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await prayerTimesGet(
      req('/api/prayer-times?latitude=40.4093&longitude=49.8671&date=2026-11-21')
    );

    expect(res.status).toBe(200);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/timings/21-11-2026');
  });

  it('maps Algerian, Moroccan and JAKIM slugs to the correct Aladhan method ids', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) =>
      jsonResponse({
        code: 200,
        status: 'OK',
        data: {
          timings: { Fajr: '05:00', Sunrise: '06:20', Dhuhr: '12:00', Asr: '15:30', Maghrib: '18:00', Isha: '19:30' },
          date: { hijri: { day: '1', month: { en: 'Rabi' }, year: '1448' } },
          meta: { method: { name: 'MWL' }, timezone: 'UTC' },
        },
      })
    );
    vi.stubGlobal('fetch', fetchMock);

    for (const [slug, code] of [
      ['algerian', '19'],
      ['moroccan', '21'],
      ['jakim', '17'],
    ] as const) {
      const res = await prayerTimesGet(
        req(`/api/prayer-times?latitude=10&longitude=10&method=${slug}`)
      );
      expect(res.status).toBe(200);
      const url = String(fetchMock.mock.calls.at(-1)?.[0]);
      expect(url).toContain(`method=${code}`);
    }
  });

  it('GET /api/ebooks returns the empty DB catalog with no static fallback', async () => {
    const res = await ebooksGet(req('/api/ebooks?category=All'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      ebooks: [],
      categories: [],
      languages: [],
      featured: [],
      total: 0,
      hasMore: false,
    });
    expect(body.source).toBeUndefined();

    const search = await ebooksGet(req('/api/ebooks?search=zzz-no-such-book-zzz'));
    expect((await search.json()).ebooks).toEqual([]);
  });

  it('POST /api/ebooks requires an id and tolerates unknown ids', async () => {
    expect((await ebooksPost(postJson('/api/ebooks', {}))).status).toBe(400);
    expect((await ebooksPost(postJson('/api/ebooks', { id: 'some-book' }))).status).toBe(200);
  });

  it('GET /api/ebooks/[id]/{stream,download} return 404 for unknown ids', async () => {
    const stream = await ebookStreamGet(req('/api/ebooks/does-not-exist/stream'), {
      params: Promise.resolve({ id: 'does-not-exist' }),
    });
    expect(stream.status).toBe(404);

    const download = await ebookDownloadGet(req('/api/ebooks/does-not-exist/download'), {
      params: Promise.resolve({ id: 'does-not-exist' }),
    });
    expect(download.status).toBe(404);
  });

  it('GET /api/download-zip returns 200 when the export archive exists', async () => {
    const res = await downloadZipGet(req('/api/download-zip'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/zip');
  });
});

describe('user-data routes (anonymous bucket)', () => {
  it('GET /api/dhikr returns the type catalog; POST validates the session body', async () => {
    const list = await dhikrGet(req('/api/dhikr'));
    expect(list.status).toBe(200);
    expect((await list.json()).types).toHaveLength(6);

    expect((await dhikrPost(postJson('/api/dhikr', { type: 'evil', count: 1 }))).status).toBe(400);
    expect((await dhikrPost(postJson('/api/dhikr', { type: 'subhanallah', count: 0 }))).status).toBe(400);
    expect((await dhikrPost(postJson('/api/dhikr', { type: 'subhanallah', count: 33 }))).status).toBe(201);
  });

  it('bookmarks: read, validate, delete-by-id contract', async () => {
    expect(await (await bookmarksGet()).json()).toEqual([]);

    expect((await bookmarksPost(postJson('/api/bookmarks', {}))).status).toBe(400);
    expect((await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 999, ayahNumber: 1 }))).status).toBe(400);
    expect((await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 }))).status).toBe(201);

    // No id/surah/ayah → 400 (explicit, never a silent deleteMany)
    expect((await bookmarksDelete(req('/api/bookmarks', { method: 'DELETE' }))).status).toBe(400);
    // Unknown id → 404
    expect((await bookmarksDelete(req('/api/bookmarks?id=missing', { method: 'DELETE' }))).status).toBe(404);
  });

  it('collections: read, validate, delete contract', async () => {
    expect(await (await collectionsGet()).json()).toEqual([]);
    expect((await collectionsPost(postJson('/api/collections', { name: '   ' }))).status).toBe(400);
    expect((await collectionsPost(postJson('/api/collections', { name: 'Favourites' }))).status).toBe(201);

    // Deleting without an id is a validation error (F185 — was a misleading
    // 200 no-op success that the client could not distinguish from a real delete)
    const res = await collectionsDelete(req('/api/collections', { method: 'DELETE' }));
    expect(res.status).toBe(400);
  });

  it('progress: read + write contract', async () => {
    expect(await (await progressGet()).json()).toEqual([]);
    const res = await progressPost(postJson('/api/progress', { surahNumber: 2, ayahNumber: 255 }));
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
  });

  it('prayer-log: date validation + filtered read', async () => {
    expect((await prayerLogGet(req('/api/prayer-log?from=not-a-date'))).status).toBe(400);
    expect((await prayerLogGet(req('/api/prayer-log?from=2026-01-01&to=2026-01-31'))).status).toBe(200);

    expect((await prayerLogPost(postJson('/api/prayer-log', { date: 'yesterday' }))).status).toBe(400);
    const ok = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01', fajr: true }));
    expect(ok.status).toBe(200);
  });
});

describe('dynamic catalogs (Phase C)', () => {
  it('GET /api/editions returns the full catalog with kind filtering', async () => {
    const all = await editionsGet(req('/api/editions'));
    expect(all.status).toBe(200);
    const allBody = await all.json();
    expect(allBody.total).toBe(TRANSLATION_EDITIONS.length + TAFSIR_EDITIONS.length);
    expect(['db', 'static']).toContain(allBody.source);

    const tafsirs = await editionsGet(req('/api/editions?kind=tafsir'));
    expect((await tafsirs.json()).total).toBe(TAFSIR_EDITIONS.length);
  });

  it('GET /api/verse-of-the-day is deterministic per date and falls back to static', async () => {
    const res = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.verse.surah).toBeGreaterThan(0);
    expect(body.key).toBeTruthy();
    expect(['db', 'static']).toContain(body.source);

    // Malformed date falls back to today instead of failing
    expect((await verseGet(req('/api/verse-of-the-day?date=01-01-2026'))).status).toBe(200);
  });
});

describe('auth registration', () => {
  it('POST /api/auth/register validates email + password', async () => {
    expect((await registerPost(postJson('/api/auth/register', { email: 'nope', password: 'longenough1' }))).status).toBe(400);
    expect((await registerPost(postJson('/api/auth/register', { email: 'a@b.co', password: 'short' }))).status).toBe(400);

    const ok = await registerPost(postJson('/api/auth/register', { email: 'User@Example.com', password: 'longenough1' }));
    expect(ok.status).toBe(201);
    const body = await ok.json();
    expect(body.user.email).toBe('user@example.com');
  });

  it('replaces the password when an unverified account is re-registered', async () => {
    mockedDb.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'pending@example.com',
      name: 'Old Name',
      emailVerified: null,
      passwordHash: 'attacker-chosen-hash',
    });

    const request = req('/api/auth/register', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        // Distinct bucket so this test cannot exhaust the register rate limit.
        'x-forwarded-for': '203.0.113.55',
      },
      body: JSON.stringify({
        email: 'pending@example.com',
        password: 'victim-password-1',
        name: 'Victim',
      }),
    });

    const res = await registerPost(request);
    expect(res.status).toBe(200);
    const body = await res.json();

    // No account enumeration: the response must not echo the stored identity.
    expect(body.user).toBeUndefined();

    const update = mockedDb.user.update.mock.calls.at(-1)?.[0] as {
      where: { id: string };
      data: { passwordHash?: string; name?: string };
    };
    expect(update.where).toEqual({ id: 'u1' });
    expect(update.data.passwordHash).not.toBe('attacker-chosen-hash');
    expect(update.data.passwordHash).toMatch(/^scrypt\$/);
    expect(update.data.name).toBe('Victim');
  });
});
