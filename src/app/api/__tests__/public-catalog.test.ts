/**
 * Public catalog API route integration tests (P5).
 *
 * Covers the DB-backed catalogs that previously had no dedicated coverage:
 * editions, prayer methods, reciters, tajweed rules, Islamic events, the verse
 * of the day and the operational health probe.
 *
 * Every handler is imported and executed directly against a mocked `@/lib/db`
 * (see `test-db-mock.ts`), so the real request pipeline runs: query parsing →
 * cache layer → DB query → fallback logic → status + response shape.
 *
 * Two behaviours are load-bearing and asserted explicitly:
 *   1. A reachable-but-empty catalog falls back to static data and is never
 *      cached as an empty list, so a later seed becomes visible,
 *   2. the L1 cache is per-process, so each test deletes the keys its route
 *      uses; otherwise a cached value would leak into the next test.
 */
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/seed-helpers', () => ({
  ensureEditions: vi.fn(async () => undefined),
  ensureVersePool: vi.fn(async () => undefined),
  ensurePrayerMethods: vi.fn(async () => undefined),
  ensureReciters: vi.fn(async () => undefined),
  ensureTajweedRules: vi.fn(async () => undefined),
  ensureIslamicEvents: vi.fn(async () => undefined),
}));

import { db, isDbAvailable } from '@/lib/db';
import { l1Delete } from '@/lib/kv';
import { GET as editionsGet } from '@/app/api/editions/route';
import { GET as prayerMethodsGet } from '@/app/api/prayer-methods/route';
import { GET as recitersGet } from '@/app/api/reciters/route';
import { GET as tajweedRulesGet } from '@/app/api/tajweed-rules/route';
import { GET as islamicEventsGet } from '@/app/api/islamic-events/route';
import { GET as verseGet } from '@/app/api/verse-of-the-day/route';
import { GET as healthGet } from '@/app/api/health/route';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';
import { PRAYER_METHODS } from '@/lib/prayer-times';
import { reciters as RECITERS } from '@/data/surahs';
import { TAJWEED_RULE_LIST } from '@/lib/quran-types';
import { ISLAMIC_EVENTS } from '@/lib/hijri-date';
import { getVerseOfTheDay, getVerseSelection } from '@/lib/verse-of-the-day';

/** The subset of the Prisma client these routes touch, exposed as vi mocks. */
type CatalogDbMock = {
  edition: { findMany: Mock };
  prayerMethod: { findMany: Mock };
  reciter: { findMany: Mock };
  tajweedRule: { findMany: Mock };
  islamicEvent: { findMany: Mock };
  verseOfTheDay: { findMany: Mock };
  $queryRaw: Mock;
};

const mockedDb = db as unknown as CatalogDbMock;
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

/** Cache-aside keys the routes write to the in-process L1 cache. */
const L1_KEYS = ['prayer-methods:public:v2', 'reciters:public:v3', 'tajweed-rules:public', 'islamic-events:public'];

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, init);
}

function lastFindManyArg(mock: Mock): Record<string, unknown> {
  const calls = mock.mock.calls;
  return (calls[calls.length - 1]?.[0] ?? {}) as Record<string, unknown>;
}

beforeEach(() => {
  vi.restoreAllMocks();

  // L1 cache isolation: a route's cached value survives between tests in the
  // same process unless it is explicitly dropped.
  for (const key of L1_KEYS) l1Delete(key);

  // Explicit "empty but healthy" defaults (same contract as test-db-mock).
  mockedIsDbAvailable.mockResolvedValue(true);
  mockedDb.$queryRaw.mockResolvedValue([{ '1': 1 }]);
  mockedDb.edition.findMany.mockResolvedValue([]);
  mockedDb.prayerMethod.findMany.mockResolvedValue([]);
  mockedDb.reciter.findMany.mockResolvedValue([]);
  mockedDb.tajweedRule.findMany.mockResolvedValue([]);
  mockedDb.islamicEvent.findMany.mockResolvedValue([]);
  mockedDb.verseOfTheDay.findMany.mockResolvedValue([]);
});

/** A row as Prisma returns it from `edition.findMany` (no select clause). */
function editionRow(id: string, kind: 'translation' | 'tafsir') {
  const meta = { id, kind, name: `name-${id}`, language: 'en' };
  return { id, kind, name: `name-${id}`, language: 'en', meta, createdAt: new Date(), updatedAt: new Date() };
}

describe('GET /api/editions', () => {
  it('serves DB rows as meta objects with a 10-minute shared cache', async () => {
    const rows = [editionRow('en.sahih', 'translation'), editionRow('ar.tafsir.baghawy', 'tafsir')];
    mockedDb.edition.findMany.mockResolvedValue(rows);

    const res = await editionsGet(req('/api/editions'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ editions: rows.map((r) => r.meta), source: 'db', total: 2 });
    expect(res.headers.get('cache-control')).toContain('s-maxage=600');
  });

  it('applies a valid kind filter in the DB where clause and treats an invalid kind as all', async () => {
    mockedDb.edition.findMany.mockResolvedValue([editionRow('en.sahih', 'translation')]);

    const filtered = await editionsGet(req('/api/editions?kind=translation'));
    expect(filtered.status).toBe(200);
    expect(lastFindManyArg(mockedDb.edition.findMany).where).toEqual({ kind: 'translation' });

    const bogus = await editionsGet(req('/api/editions?kind=not-a-kind'));
    expect(bogus.status).toBe(200);
    expect(lastFindManyArg(mockedDb.edition.findMany).where).toBeUndefined();
  });

  it('falls back to the static catalog when the DB is empty', async () => {
    const res = await editionsGet(req('/api/editions'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.total).toBe(TRANSLATION_EDITIONS.length + TAFSIR_EDITIONS.length);
    expect(body.editions).toHaveLength(body.total);
    expect(
      body.editions.every((e: { kind: string }) => e.kind === 'translation' || e.kind === 'tafsir')
    ).toBe(true);

    const tafsir = await editionsGet(req('/api/editions?kind=tafsir'));
    const tafsirBody = await tafsir.json();
    expect(tafsirBody.source).toBe('static');
    expect(tafsirBody.total).toBe(TAFSIR_EDITIONS.length);
  });

  it('falls back to the static catalog when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await editionsGet(req('/api/editions'));

    expect(res.status).toBe(200);
    expect((await res.json()).source).toBe('static');
    expect(mockedDb.edition.findMany).not.toHaveBeenCalled();
  });

  it('falls back to the static catalog when the query throws', async () => {
    mockedDb.edition.findMany.mockRejectedValue(new Error('relation "Edition" does not exist'));

    const res = await editionsGet(req('/api/editions'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.total).toBe(TRANSLATION_EDITIONS.length + TAFSIR_EDITIONS.length);
  });
});

describe('GET /api/prayer-methods', () => {
  it('maps active DB rows to the public shape and caches for an hour', async () => {
    const rows = [
      {
        id: 'mwl',
        name: 'Muslim World League (MWL)',
        displayName: 'MWL',
        params: { fajrAngle: 18, ishaAngle: 17 },
        isActive: true,
        sortOrder: 0,
      },
    ];
    mockedDb.prayerMethod.findMany.mockResolvedValue(rows);

    const res = await prayerMethodsGet();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      methods: [{
        id: 'mwl',
        name: 'Muslim World League (MWL)',
        shortName: 'MWL',
        fajrAngle: 18,
        ishaAngle: 17,
        description: PRAYER_METHODS.find((method) => method.id === 'mwl')!.description,
        displayName: 'MWL',
        params: { fajrAngle: 18, ishaAngle: 17 },
      }],
      source: 'db',
    });
    expect(res.headers.get('cache-control')).toContain('max-age=3600');
  });

  it('prefers the admin-editable columns over the seeded params blob', async () => {
    mockedDb.prayerMethod.findMany.mockResolvedValue([
      {
        id: 'mwl',
        name: 'Admin Name',
        displayName: 'Admin Short',
        params: {
          name: 'Old Name',
          shortName: 'Old',
          fajrAngle: 18,
          ishaAngle: 17,
          description: 'Old description',
        },
        isActive: true,
        sortOrder: 0,
      },
    ]);

    const res = await prayerMethodsGet();
    const body = await res.json();

    expect(body.methods[0]).toMatchObject({
      id: 'mwl',
      name: 'Admin Name',
      shortName: 'Admin Short',
      fajrAngle: 18,
      ishaAngle: 17,
      description: 'Old description',
    });
  });

  it('falls back to 17° when a custom method has neither Isha angle nor minutes', async () => {
    mockedDb.prayerMethod.findMany.mockResolvedValue([
      { id: 'custom', name: 'Custom', displayName: 'C', params: {}, isActive: true, sortOrder: 0 },
    ]);

    const res = await prayerMethodsGet();
    const body = await res.json();

    expect(body.methods[0]).toMatchObject({ id: 'custom', ishaAngle: 17 });
    expect(body.methods[0].ishaMinutes).toBeUndefined();
  });

  it('keeps minute-based Isha methods intact', async () => {
    mockedDb.prayerMethod.findMany.mockResolvedValue([
      {
        id: 'umm_al_qura',
        name: 'Umm al-Qura',
        displayName: 'Umm al-Qura',
        params: { fajrAngle: 18.5, ishaAngle: null, ishaMinutes: 90 },
        isActive: true,
        sortOrder: 0,
      },
    ]);

    const res = await prayerMethodsGet();
    const body = await res.json();

    expect(body.methods[0]).toMatchObject({ ishaAngle: null, ishaMinutes: 90 });
  });

  it('serves the static list when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await prayerMethodsGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ methods: PRAYER_METHODS, source: 'static' });
    expect(mockedDb.prayerMethod.findMany).not.toHaveBeenCalled();
  });

  it('falls back to static data when the DB has no rows (never caches an empty list)', async () => {
    mockedDb.prayerMethod.findMany.mockResolvedValue([]);

    const res = await prayerMethodsGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ methods: PRAYER_METHODS, source: 'static' });
  });

  it('falls back to the static list when the query throws', async () => {
    mockedDb.prayerMethod.findMany.mockRejectedValue(new Error('connection reset'));

    const res = await prayerMethodsGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ methods: PRAYER_METHODS, source: 'static' });
  });
});

describe('GET /api/reciters', () => {
  const validTemplate =
    'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/{surah}.mp3';

  it('maps active DB rows to the public shape and caches for an hour', async () => {
    const rows = [
      {
        id: 'ar.alafasy',
        name: 'Mishary Rashid Alafasy',
        nameArabic: 'مشاري راشد العفاسي',
        style: 'Murattal',
        quality: 64,
        folder: 'Alafasy_128kbps',
        surahUrl: validTemplate,
        isActive: true,
        sortOrder: 1,
      },
    ];
    mockedDb.reciter.findMany.mockResolvedValue(rows);

    const res = await recitersGet();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      reciters: [
        {
          id: 'ar.alafasy',
          name: 'Mishary Rashid Alafasy',
          nameArabic: 'مشاري راشد العفاسي',
          style: 'Murattal',
          quality: 64,
          folder: 'Alafasy_128kbps',
          surahUrl: validTemplate,
        },
      ],
      source: 'db',
    });
    expect(res.headers.get('cache-control')).toContain('max-age=3600');
  });

  it('omits stored full-surah templates that fail the SSRF allowlist', async () => {
    mockedDb.reciter.findMany.mockResolvedValue([
      {
        id: 'ar.alafasy',
        name: 'Mishary Rashid Alafasy',
        nameArabic: 'مشاري راشد العفاسي',
        style: 'Murattal',
        quality: 64,
        folder: 'Alafasy_128kbps',
        surahUrl: 'https://example.test/surah/{surah}.mp3',
        isActive: true,
        sortOrder: 1,
      },
    ]);

    const res = await recitersGet();
    const body = await res.json();
    expect(body.reciters[0].surahUrl).toBeUndefined();
  });

  it('normalizes seeded array qualities to a single bitrate', async () => {
    // Prisma seeds `quality` as Int[] ([64, 128]). It must not leak an array
    // into the client, where size estimates / audio URLs expect a number.
    mockedDb.reciter.findMany.mockResolvedValue([
      {
        id: 'Fares_Abbad',
        name: 'Fares Abbad',
        nameArabic: 'فارس عباد',
        style: 'Murattal',
        quality: [64, 128],
        folder: 'Fares_Abbad_64kbps',
        surahUrl: null,
        isActive: true,
        sortOrder: 10,
      },
    ]);

    const res = await recitersGet();
    const body = await res.json();
    // Folder (everyayah) reciters derive their bitrate from the folder name;
    // the DB's generic [64, 128] must not be forwarded as an array.
    expect(body.reciters[0].quality).toBeUndefined();
    expect(Array.isArray(body.reciters[0].quality)).toBe(false);
    expect(body.reciters[0].folder).toBe('Fares_Abbad_64kbps');
  });

  it('serves the static reciter list when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await recitersGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reciters: RECITERS, source: 'static' });
    expect(mockedDb.reciter.findMany).not.toHaveBeenCalled();
  });

  it('falls back to the static reciter list when the query throws', async () => {
    mockedDb.reciter.findMany.mockRejectedValue(new Error('query timeout'));

    const res = await recitersGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reciters: RECITERS, source: 'static' });
  });
});

describe('GET /api/tajweed-rules', () => {
  it('maps active DB rows to the public shape', async () => {
    const rows = [
      {
        id: 'p1',
        label: 'Ghunna',
        labelAr: 'غُنَّة',
        color: '#5B9BD5',
        description: 'Nasal sound – hold for 2 counts',
        isActive: true,
        sortOrder: 0,
      },
    ];
    mockedDb.tajweedRule.findMany.mockResolvedValue(rows);

    const res = await tajweedRulesGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      rules: [
        {
          id: 'p1',
          label: 'Ghunna',
          labelAr: 'غُنَّة',
          color: '#5B9BD5',
          description: 'Nasal sound – hold for 2 counts',
        },
      ],
      source: 'db',
    });
  });

  it('serves the static rule list when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await tajweedRulesGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rules: TAJWEED_RULE_LIST, source: 'static' });
    expect(mockedDb.tajweedRule.findMany).not.toHaveBeenCalled();
  });

  it('falls back to the static rule list when the query throws', async () => {
    mockedDb.tajweedRule.findMany.mockRejectedValue(new Error('db gone'));

    const res = await tajweedRulesGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rules: TAJWEED_RULE_LIST, source: 'static' });
  });
});

describe('GET /api/islamic-events', () => {
  const dbRow = {
    id: 'evt-1',
    hijriMonth: 1,
    hijriDay: 1,
    name: 'Islamic New Year',
    nameAr: null,
    type: 'holy',
    color: 'bg-amber-500',
    description: '1st Muharram - Beginning of the Hijri calendar year',
  };

  it('returns DB rows unchanged with source "db"', async () => {
    mockedDb.islamicEvent.findMany.mockResolvedValue([dbRow]);

    const res = await islamicEventsGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ events: [dbRow], source: 'db' });
  });

  it('serves static events with event-<month>-<day> ids when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await islamicEventsGet();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.events).toHaveLength(Object.keys(ISLAMIC_EVENTS).length);
    for (const event of body.events as Array<Record<string, unknown>>) {
      expect(event.id).toMatch(/^event-\d+-\d+$/);
      expect(typeof event.hijriMonth).toBe('number');
      expect(typeof event.hijriDay).toBe('number');
      expect(typeof event.color).toBe('string');
    }
    expect(body.events).toContainEqual(
      expect.objectContaining({ id: 'event-1-1', hijriMonth: 1, hijriDay: 1, name: 'Islamic New Year' })
    );
  });

  it('falls back to static events when the DB has no rows', async () => {
    mockedDb.islamicEvent.findMany.mockResolvedValue([]);

    const res = await islamicEventsGet();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.events.length).toBeGreaterThan(0);
  });

  it('falls back to static events when the query throws', async () => {
    mockedDb.islamicEvent.findMany.mockRejectedValue(new Error('db down'));

    const res = await islamicEventsGet();

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.events).toHaveLength(Object.keys(ISLAMIC_EVENTS).length);
  });
});

describe('GET /api/verse-of-the-day', () => {
  const TEST_DATE = new Date(2026, 0, 1);
  const SELECTION = getVerseSelection(TEST_DATE);
  const STATIC_VERSE = getVerseOfTheDay(TEST_DATE);

  it('selects by a deterministic key and serves the matching DB row with a 1-hour shared cache', async () => {
    const row = {
      id: 'verse-1',
      key: SELECTION.key,
      surah: 2,
      ayah: 255,
      text: 'DB verse text',
      arabic: 'DB arabic text',
      name: 'DB verse name',
      occasion: null,
      occasionEmoji: null,
    };
    mockedDb.verseOfTheDay.findMany.mockResolvedValue([row]);

    const res = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('db');
    expect(body.key).toBe(SELECTION.key);
    expect(body.verse).toEqual({
      surah: 2,
      ayah: 255,
      text: 'DB verse text',
      arabic: 'DB arabic text',
      name: 'DB verse name',
    });
    expect(lastFindManyArg(mockedDb.verseOfTheDay.findMany).where).toEqual({ key: SELECTION.key });
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');

    // Same ?date= always yields the same key (never time-of-request dependent).
    const again = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));
    expect((await again.json()).key).toBe(SELECTION.key);
  });

  it('falls back to the static verse when the DB is empty', async () => {
    const res = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.key).toBe(SELECTION.key);
    expect(body.verse).toEqual(STATIC_VERSE);
  });

  it('falls back to the static verse when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.verse).toEqual(STATIC_VERSE);
    expect(mockedDb.verseOfTheDay.findMany).not.toHaveBeenCalled();
  });

  it('falls back to the static verse when the query throws', async () => {
    mockedDb.verseOfTheDay.findMany.mockRejectedValue(new Error('db down'));

    const res = await verseGet(req('/api/verse-of-the-day?date=2026-01-01'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe('static');
    expect(body.verse).toEqual(STATIC_VERSE);
  });

  it('treats a malformed date as today (200, never a 400)', async () => {
    const res = await verseGet(req('/api/verse-of-the-day?date=01-01-2026'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.key).toBe(getVerseSelection().key);
    expect(body.verse.surah).toBeGreaterThan(0);
  });
});

describe('GET /api/health', () => {
  it('reports DB/cache/limiter state without leaking secrets or row counts', async () => {
    const res = await healthGet(req('/api/health'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.database.ok).toBe(true);
    expect(typeof body.database.latencyMs).toBe('number');
    expect(body.cache.shared).toBe(false); // no Redis in tests
    expect(body.rateLimit).toBe('memory');
    expect(body.storage).toEqual({ driver: 'local', ready: true });
    expect(Number.isInteger(body.uptimeSec)).toBe(true);
    expect(res.headers.get('cache-control')).toBe('no-store');

    // Minimal, reconnaissance-free surface: no credentials, no row counts.
    expect(Object.keys(body).sort()).toEqual(['cache', 'commit', 'database', 'ok', 'rateLimit', 'storage', 'uptimeSec']);
    expect(Object.keys(body.database).sort()).toEqual(['latencyMs', 'ok']);
    const raw = JSON.stringify(body);
    expect(raw).not.toMatch(/password|secret|token|api[_-]?key|rowcount/i);
  });

  it('returns 503 with database.ok false when the DB is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);

    const res = await healthGet(req('/api/health'));

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.database).toEqual({ ok: false, latencyMs: null });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(mockedDb.$queryRaw).not.toHaveBeenCalled();
  });

  it('returns 503 when the probe query rejects even though isDbAvailable is true', async () => {
    mockedDb.$queryRaw.mockRejectedValue(new Error('connection refused'));

    const res = await healthGet(req('/api/health'));

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.database.ok).toBe(false);
  });
});

describe('public access posture', () => {
  it('serves every catalog route without credentials and never rate-limits these GETs', async () => {
    const responses = await Promise.all([
      editionsGet(req('/api/editions')),
      prayerMethodsGet(),
      recitersGet(),
      tajweedRulesGet(),
      islamicEventsGet(),
      verseGet(req('/api/verse-of-the-day?date=2026-01-01')),
      healthGet(req('/api/health')),
    ]);

    for (const res of responses) {
      expect(res.status).toBe(200); // no 401/429 on public catalogs
      expect(res.headers.get('www-authenticate')).toBeNull();
      expect(res.headers.get('retry-after')).toBeNull();
    }
  });
});
