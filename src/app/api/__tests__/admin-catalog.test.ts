/**
 * Admin catalog route integration tests (P5 — docs/BACKEND-AUDIT.md).
 *
 * Covers the six content-catalog admin routes end-to-end against a mocked
 * `@/lib/db` and a steerable rate limiter:
 *   prayer-methods · reciters · tajweed-rules · islamic-events · editions · app-config
 *
 * Contract asserted (the hardened behaviour, never a fake success):
 *   - no Bearer token                  → 401
 *   - isDbAvailable() false            → 503 (editions GET degrades to an empty catalog)
 *   - rate limiter denies              → 429
 *   - zod/strict payload violations    → 400
 *   - Prisma P2002 / P2025             → 409 / 404
 *   - any other DB failure             → 500
 *   - successful reads                 → Cache-Control: no-store
 *
 * Hermetic: no real DB, no network, no dev server.
 */
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

vi.mock('@/lib/seed-helpers', () => ({
  ensureEditions: vi.fn(async () => undefined),
  ensureVersePool: vi.fn(async () => undefined),
}));

// The limiter itself is unit-tested in src/lib/__tests__/. Here we only need to
// steer the allow/deny decision; getClientIp is pinned so keys are deterministic.
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: vi.fn(() => 'test-ip'),
}));

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateAdminPassword } from '@/lib/admin-auth';

import { GET as prayerMethodsGet, POST as prayerMethodsPost, DELETE as prayerMethodsDelete } from '@/app/api/admin/prayer-methods/route';
import { GET as recitersGet, POST as recitersPost, DELETE as recitersDelete } from '@/app/api/admin/reciters/route';
import { GET as tajweedGet, POST as tajweedPost, DELETE as tajweedDelete } from '@/app/api/admin/tajweed-rules/route';
import { GET as eventsGet, POST as eventsPost, DELETE as eventsDelete } from '@/app/api/admin/islamic-events/route';
import { GET as editionsGet, POST as editionsPost, DELETE as editionsDelete } from '@/app/api/admin/editions/route';
import { GET as configGet, POST as configPost, DELETE as configDelete } from '@/app/api/admin/app-config/route';

const PM = '/api/admin/prayer-methods';
const REC = '/api/admin/reciters';
const TAJ = '/api/admin/tajweed-rules';
const EVT = '/api/admin/islamic-events';
const EDT = '/api/admin/editions';
const CFG = '/api/admin/app-config';

const ADMIN_PASSWORD = 'test-admin-password';
const token = validateAdminPassword(ADMIN_PASSWORD) as string;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}, authed = false): NextRequest {
  const headers = new Headers(init?.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function postJson(path: string, body: unknown, authed = false): NextRequest {
  return req(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, authed);
}

type ModelMock = { findMany: Mock; findUnique: Mock; upsert: Mock; delete: Mock };

const dbMock = db as unknown as {
  prayerMethod: ModelMock;
  reciter: ModelMock;
  tajweedRule: ModelMock;
  islamicEvent: ModelMock;
  edition: ModelMock;
  appConfig: ModelMock;
};

/** Prisma errors the routes discriminate with `instanceof` / `.code`. */
function prismaError(code: 'P2002' | 'P2025'): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError(`Mock Prisma error ${code}`, {
    code,
    clientVersion: 'test',
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
});

describe('admin auth token', () => {
  it('is issued for the configured test password (precondition for the suite)', () => {
    expect(token).toMatch(/^noor\.\d+\.[0-9a-f]{64}$/);
  });
});

describe('unauthenticated requests → 401', () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ['GET /api/admin/prayer-methods', () => prayerMethodsGet(req(PM))],
    ['POST /api/admin/prayer-methods', () => prayerMethodsPost(postJson(PM, {}))],
    ['DELETE /api/admin/prayer-methods', () => prayerMethodsDelete(req(`${PM}?id=x`, { method: 'DELETE' }))],
    ['GET /api/admin/reciters', () => recitersGet(req(REC))],
    ['POST /api/admin/reciters', () => recitersPost(postJson(REC, {}))],
    ['DELETE /api/admin/reciters', () => recitersDelete(req(`${REC}?id=x`, { method: 'DELETE' }))],
    ['GET /api/admin/tajweed-rules', () => tajweedGet(req(TAJ))],
    ['POST /api/admin/tajweed-rules', () => tajweedPost(postJson(TAJ, {}))],
    ['DELETE /api/admin/tajweed-rules', () => tajweedDelete(req(`${TAJ}?id=x`, { method: 'DELETE' }))],
    ['GET /api/admin/islamic-events', () => eventsGet(req(EVT))],
    ['POST /api/admin/islamic-events', () => eventsPost(postJson(EVT, {}))],
    ['DELETE /api/admin/islamic-events', () => eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=1`, { method: 'DELETE' }))],
    ['GET /api/admin/editions', () => editionsGet(req(EDT))],
    ['POST /api/admin/editions', () => editionsPost(postJson(EDT, {}))],
    ['DELETE /api/admin/editions', () => editionsDelete(req(`${EDT}?id=x`, { method: 'DELETE' }))],
    ['GET /api/admin/app-config', () => configGet(req(CFG))],
    ['POST /api/admin/app-config', () => configPost(postJson(CFG, {}))],
    ['DELETE /api/admin/app-config', () => configDelete(req(`${CFG}?key=x`, { method: 'DELETE' }))],
  ];

  it.each(cases)('%s → 401', async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('Unauthorized');
  });
});

describe('database unavailable', () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ['GET prayer-methods', () => prayerMethodsGet(req(PM, {}, true))],
    ['POST prayer-methods', () => prayerMethodsPost(postJson(PM, {}, true))],
    ['DELETE prayer-methods', () => prayerMethodsDelete(req(`${PM}?id=x`, { method: 'DELETE' }, true))],
    ['GET reciters', () => recitersGet(req(REC, {}, true))],
    ['POST reciters', () => recitersPost(postJson(REC, {}, true))],
    ['DELETE reciters', () => recitersDelete(req(`${REC}?id=x`, { method: 'DELETE' }, true))],
    ['GET tajweed-rules', () => tajweedGet(req(TAJ, {}, true))],
    ['POST tajweed-rules', () => tajweedPost(postJson(TAJ, {}, true))],
    ['DELETE tajweed-rules', () => tajweedDelete(req(`${TAJ}?id=x`, { method: 'DELETE' }, true))],
    ['GET islamic-events', () => eventsGet(req(EVT, {}, true))],
    ['POST islamic-events', () => eventsPost(postJson(EVT, {}, true))],
    ['DELETE islamic-events', () => eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=1`, { method: 'DELETE' }, true))],
    ['GET app-config', () => configGet(req(CFG, {}, true))],
    ['POST app-config', () => configPost(postJson(CFG, {}, true))],
    ['DELETE app-config', () => configDelete(req(`${CFG}?key=x`, { method: 'DELETE' }, true))],
  ];

  it.each(cases)('%s → 503 when the database is down', async (_name, call) => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const res = await call();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('GET /api/admin/editions degrades to an empty catalog instead of failing', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const res = await editionsGet(req(EDT, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ editions: [], source: 'none' });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});

describe('rate limiter denial → 429', () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ['POST prayer-methods', () => prayerMethodsPost(postJson(PM, { id: 'm1', name: 'M', displayName: 'M' }, true))],
    ['DELETE prayer-methods', () => prayerMethodsDelete(req(`${PM}?id=m1`, { method: 'DELETE' }, true))],
    ['POST reciters', () => recitersPost(postJson(REC, { id: 'ar.test', name: 'R', nameArabic: 'R', style: 'S' }, true))],
    ['DELETE reciters', () => recitersDelete(req(`${REC}?id=ar.test`, { method: 'DELETE' }, true))],
    ['POST tajweed-rules', () => tajweedPost(postJson(TAJ, { id: 'p1', label: 'L', labelAr: 'L', color: '#123456', description: 'D' }, true))],
    ['DELETE tajweed-rules', () => tajweedDelete(req(`${TAJ}?id=p1`, { method: 'DELETE' }, true))],
    ['POST islamic-events', () => eventsPost(postJson(EVT, { hijriMonth: 1, hijriDay: 1, name: 'E', type: 'eid', color: '#123456', description: 'D' }, true))],
    ['DELETE islamic-events', () => eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=1`, { method: 'DELETE' }, true))],
    ['POST editions', () => editionsPost(postJson(EDT, { id: 'xx.test', kind: 'translation', name: 'T', language: 'en' }, true))],
    ['DELETE editions', () => editionsDelete(req(`${EDT}?id=xx.test`, { method: 'DELETE' }, true))],
    ['POST app-config', () => configPost(postJson(CFG, { key: 'k', value: 'v', type: 'string' }, true))],
    ['DELETE app-config', () => configDelete(req(`${CFG}?key=k`, { method: 'DELETE' }, true))],
  ];

  it.each(cases)('%s → 429 when the limiter denies', async (_name, call) => {
    vi.mocked(checkRateLimit).mockResolvedValue(false);
    const res = await call();
    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('Too many requests');
  });
});

describe('prayer-methods', () => {
  const valid = { id: 'mwl', name: 'Muslim World League', displayName: 'MWL' };

  it('GET returns the active catalog with no-store; ?all=true includes inactive', async () => {
    const res = await prayerMethodsGet(req(PM, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ methods: [] });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.prayerMethod.findMany).toHaveBeenLastCalledWith({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    const all = await prayerMethodsGet(req(`${PM}?all=true`, {}, true));
    expect(all.status).toBe(200);
    expect(dbMock.prayerMethod.findMany).toHaveBeenLastCalledWith({
      where: {},
      orderBy: { sortOrder: 'asc' },
    });
  });

  it('POST rejects invalid ids, missing displayName, unknown keys and out-of-range sortOrder', async () => {
    const invalids = [
      { ...valid, id: 'Bad ID' },
      { ...valid, id: 'bad id' },
      { id: 'mwl', name: 'MWL' },
      { ...valid, extra: true },
      { ...valid, sortOrder: 10001 },
    ];
    for (const body of invalids) {
      const res = await prayerMethodsPost(postJson(PM, body, true));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Invalid request');
    }
    expect(dbMock.prayerMethod.upsert).not.toHaveBeenCalled();
  });

  it('POST creates with isActive true, sortOrder 0 and params {} defaults', async () => {
    const res = await prayerMethodsPost(postJson(PM, valid, true));
    expect(res.status).toBe(201);
    expect((await res.json()).method.id).toBe('mwl');

    const args = dbMock.prayerMethod.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ id: 'mwl' });
    expect(args.create).toMatchObject({ id: 'mwl', isActive: true, sortOrder: 0, params: {} });
    expect(args.update).toMatchObject({ isActive: true, sortOrder: 0 });
  });

  it('POST maps P2002 to 409 and any other DB failure to 500', async () => {
    dbMock.prayerMethod.upsert.mockRejectedValueOnce(prismaError('P2002'));
    expect((await prayerMethodsPost(postJson(PM, valid, true))).status).toBe(409);

    dbMock.prayerMethod.upsert.mockRejectedValueOnce(new Error('boom'));
    const res = await prayerMethodsPost(postJson(PM, valid, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to create/update prayer method');
  });

  it('DELETE validates the id and maps P2025/other failures', async () => {
    expect((await prayerMethodsDelete(req(PM, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await prayerMethodsDelete(req(`${PM}?id=${'a'.repeat(65)}`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.prayerMethod.delete.mockRejectedValueOnce(prismaError('P2025'));
    expect((await prayerMethodsDelete(req(`${PM}?id=missing`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await prayerMethodsDelete(req(`${PM}?id=mwl`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true });

    dbMock.prayerMethod.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await prayerMethodsDelete(req(`${PM}?id=mwl`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});

describe('reciters', () => {
  const valid = { id: 'ar.test', name: 'Test Reciter', nameArabic: 'قارئ تجريبي', style: 'Murattal' };

  it('GET returns the catalog with no-store', async () => {
    const res = await recitersGet(req(REC, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reciters: [] });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('POST rejects uppercase ids, bad quality values, bad URLs and missing nameArabic', async () => {
    const invalids = [
      { ...valid, id: 'AR.Test' },
      { ...valid, quality: [0] },
      { ...valid, quality: [400] },
      { ...valid, surahUrl: 'not-a-url' },
      { ...valid, surahUrl: 'https://example.test/surah/{surah}.mp3' },
      { ...valid, surahUrl: 'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/index.mp3' },
      { ...valid, surahUrl: 'http://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/{surah}.mp3' },
      { id: 'ar.test', name: 'No Arabic', style: 'Murattal' },
    ];
    for (const body of invalids) {
      const res = await recitersPost(postJson(REC, body, true));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Invalid request');
    }
    expect(dbMock.reciter.upsert).not.toHaveBeenCalled();
  });

  it('POST accepts and persists an allowlisted {surah} template', async () => {
    const template =
      'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/{surah}.mp3';

    const res = await recitersPost(postJson(REC, { ...valid, surahUrl: template }, true));
    expect(res.status).toBe(201);

    const args = dbMock.reciter.upsert.mock.calls[0][0];
    expect(args.create.surahUrl).toBe(template);
  });

  it('POST creates with the default quality and null folder/surahUrl', async () => {
    const res = await recitersPost(postJson(REC, valid, true));
    expect(res.status).toBe(201);
    expect((await res.json()).reciter.id).toBe('ar.test');

    const args = dbMock.reciter.upsert.mock.calls[0][0];
    expect(args.create).toMatchObject({
      id: 'ar.test',
      quality: [64, 128],
      folder: null,
      surahUrl: null,
      isActive: true,
      sortOrder: 0,
    });
  });

  it('POST maps P2002 to 409 and any other DB failure to 500', async () => {
    dbMock.reciter.upsert.mockRejectedValueOnce(prismaError('P2002'));
    expect((await recitersPost(postJson(REC, valid, true))).status).toBe(409);

    dbMock.reciter.upsert.mockRejectedValueOnce(new Error('boom'));
    const res = await recitersPost(postJson(REC, valid, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to create/update reciter');
  });

  it('DELETE validates the id and maps P2025/other failures', async () => {
    expect((await recitersDelete(req(REC, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await recitersDelete(req(`${REC}?id=${'a'.repeat(101)}`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.reciter.delete.mockRejectedValueOnce(prismaError('P2025'));
    expect((await recitersDelete(req(`${REC}?id=missing`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await recitersDelete(req(`${REC}?id=ar.test`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true });

    dbMock.reciter.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await recitersDelete(req(`${REC}?id=ar.test`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});

describe('tajweed-rules', () => {
  const valid = { id: 'p1', label: 'Ghunnah', labelAr: 'غنة', color: '#5B9BD5', description: 'Nasalisation' };

  it('GET returns the catalog with no-store', async () => {
    const res = await tajweedGet(req(TAJ, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ rules: [] });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('POST rejects ids not matching p<digits>, bad colors and missing labelAr', async () => {
    const invalids = [
      { ...valid, id: 'x1' },
      { ...valid, color: 'red' },
      { ...valid, color: '#12' },
      { id: 'p1', label: 'Ghunnah', color: '#5B9BD5', description: 'Nasalisation' },
    ];
    for (const body of invalids) {
      const res = await tajweedPost(postJson(TAJ, body, true));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Invalid request');
    }
    expect(dbMock.tajweedRule.upsert).not.toHaveBeenCalled();
  });

  it('POST creates a valid rule', async () => {
    const res = await tajweedPost(postJson(TAJ, valid, true));
    expect(res.status).toBe(201);
    expect((await res.json()).rule.id).toBe('p1');
  });

  it('POST maps P2002 to 409 and any other DB failure to 500', async () => {
    dbMock.tajweedRule.upsert.mockRejectedValueOnce(prismaError('P2002'));
    expect((await tajweedPost(postJson(TAJ, valid, true))).status).toBe(409);

    dbMock.tajweedRule.upsert.mockRejectedValueOnce(new Error('boom'));
    const res = await tajweedPost(postJson(TAJ, valid, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to create/update tajweed rule');
  });

  it('DELETE validates the id (max 10) and maps P2025/other failures', async () => {
    expect((await tajweedDelete(req(TAJ, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await tajweedDelete(req(`${TAJ}?id=p1234567890`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.tajweedRule.delete.mockRejectedValueOnce(prismaError('P2025'));
    expect((await tajweedDelete(req(`${TAJ}?id=p9`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await tajweedDelete(req(`${TAJ}?id=p1`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true });

    dbMock.tajweedRule.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await tajweedDelete(req(`${TAJ}?id=p1`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});

describe('islamic-events', () => {
  const valid = {
    hijriMonth: 1,
    hijriDay: 1,
    name: 'Hijri New Year',
    type: 'holy',
    color: '#123456',
    description: 'Start of the Hijri year',
  };

  it('POST rejects out-of-range month/day, unknown type/color and extra keys', async () => {
    const invalids = [
      { ...valid, hijriMonth: 0 },
      { ...valid, hijriMonth: 13 },
      { ...valid, hijriDay: 0 },
      { ...valid, hijriDay: 31 },
      { ...valid, type: 'other' },
      { ...valid, color: 'blue' },
      { ...valid, extra: true },
    ];
    for (const body of invalids) {
      const res = await eventsPost(postJson(EVT, body, true));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Invalid request');
    }
    expect(dbMock.islamicEvent.upsert).not.toHaveBeenCalled();
  });

  it('POST coerces numeric strings from form inputs', async () => {
    const res = await eventsPost(postJson(EVT, { ...valid, hijriMonth: '1', hijriDay: '15' }, true));
    expect(res.status).toBe(201);

    const args = dbMock.islamicEvent.upsert.mock.calls[0][0];
    expect(args.create).toMatchObject({ id: 'event-1-15', hijriMonth: 1, hijriDay: 15 });
  });

  it('POST maps P2002 to 409 and any other DB failure to 500', async () => {
    dbMock.islamicEvent.upsert.mockRejectedValueOnce(prismaError('P2002'));
    expect((await eventsPost(postJson(EVT, valid, true))).status).toBe(409);

    dbMock.islamicEvent.upsert.mockRejectedValueOnce(new Error('boom'));
    const res = await eventsPost(postJson(EVT, valid, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to create/update islamic event');
  });

  it('DELETE requires numeric month/day and maps P2025/other failures', async () => {
    expect((await eventsDelete(req(EVT, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await eventsDelete(req(`${EVT}?hijriMonth=1`, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await eventsDelete(req(`${EVT}?hijriMonth=abc&hijriDay=1`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.islamicEvent.delete.mockRejectedValueOnce(prismaError('P2025'));
    expect((await eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=2`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=15`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true });
    expect(dbMock.islamicEvent.delete).toHaveBeenLastCalledWith({ where: { id: 'event-1-15' } });

    dbMock.islamicEvent.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await eventsDelete(req(`${EVT}?hijriMonth=1&hijriDay=15`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});

describe('editions', () => {
  const valid = { id: 'xx.test', kind: 'translation', name: 'Test Edition', language: 'en' };

  it('GET returns the DB catalog with no-store and filters by valid kind', async () => {
    const res = await editionsGet(req(EDT, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ editions: [], source: 'db', total: 0 });
    expect(res.headers.get('cache-control')).toBe('no-store');

    await editionsGet(req(`${EDT}?kind=tafsir`, {}, true));
    expect(dbMock.edition.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { kind: 'tafsir' } })
    );

    await editionsGet(req(`${EDT}?kind=bogus`, {}, true));
    const lastArgs = dbMock.edition.findMany.mock.calls[dbMock.edition.findMany.mock.calls.length - 1][0];
    expect(lastArgs.where).toBeUndefined();
  });

  it('POST rejects an invalid JSON body', async () => {
    const res = await editionsPost(
      req(EDT, { method: 'POST', body: '{not json', headers: { 'content-type': 'application/json' } }, true)
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid JSON body' });
  });

  it('POST validates id, kind, name and language', async () => {
    const invalids = [
      { ...valid, id: '..bad' },
      { ...valid, id: 'x' },
      { ...valid, kind: 'other' },
      { ...valid, name: '' },
      { ...valid, name: 'n'.repeat(121) },
      { ...valid, language: 'english' },
    ];
    for (const body of invalids) {
      const res = await editionsPost(postJson(EDT, body, true));
      expect(res.status).toBe(400);
    }
    expect(dbMock.edition.upsert).not.toHaveBeenCalled();
  });

  it('POST rejects a meta payload larger than 16KB with 413', async () => {
    const res = await editionsPost(postJson(EDT, { ...valid, meta: { blob: 'x'.repeat(17_000) } }, true));
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'meta payload too large' });
  });

  it('POST creates a new edition (201) and reports an existing one as updated (200)', async () => {
    const created = await editionsPost(postJson(EDT, valid, true));
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    expect(createdBody.updated).toBe(false);
    expect(createdBody.edition.id).toBe('xx.test');

    dbMock.edition.findUnique.mockResolvedValueOnce({ id: 'xx.test' });
    const updated = await editionsPost(postJson(EDT, { ...valid, name: 'Renamed' }, true));
    expect(updated.status).toBe(200);
    expect((await updated.json()).updated).toBe(true);
  });

  it('POST returns 503 without a database and 500 when the upsert fails', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const unavailable = await editionsPost(postJson(EDT, valid, true));
    expect(unavailable.status).toBe(503);
    expect((await unavailable.json()).error).toBe('Editions require a persistent database');

    vi.mocked(isDbAvailable).mockResolvedValue(true);
    dbMock.edition.upsert.mockRejectedValueOnce(new Error('boom'));
    const failed = await editionsPost(postJson(EDT, valid, true));
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: 'Failed to save edition' });
  });

  it('DELETE validates the id and maps P2025/other failures', async () => {
    expect((await editionsDelete(req(EDT, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await editionsDelete(req(`${EDT}?id=x`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.edition.delete.mockRejectedValueOnce(Object.assign(new Error('missing'), { code: 'P2025' }));
    expect((await editionsDelete(req(`${EDT}?id=xx.missing`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await editionsDelete(req(`${EDT}?id=xx.test`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true, id: 'xx.test' });

    dbMock.edition.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await editionsDelete(req(`${EDT}?id=xx.test`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});

describe('app-config', () => {
  it('GET returns configs with no-store and filters by section', async () => {
    const res = await configGet(req(CFG, {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ configs: [] });
    expect(res.headers.get('cache-control')).toBe('no-store');

    await configGet(req(`${CFG}?section=test`, {}, true));
    expect(dbMock.appConfig.findMany).toHaveBeenLastCalledWith({
      where: { section: 'test' },
      orderBy: { section: 'asc' },
    });
  });

  it('POST rejects invalid keys and json values that do not parse', async () => {
    const badKey = await configPost(postJson(CFG, { key: 'bad key', value: 'x', type: 'string' }, true));
    expect(badKey.status).toBe(400);
    expect((await badKey.json()).error).toBe('Invalid request');

    const badJson = await configPost(postJson(CFG, { key: 'test_key', value: 'not-json', type: 'json' }, true));
    expect(badJson.status).toBe(400);
    expect(await badJson.json()).toEqual({ error: 'Invalid JSON for type json' });
    expect(dbMock.appConfig.upsert).not.toHaveBeenCalled();
  });

  it('POST coerces a numeric string for type number and returns 201', async () => {
    const res = await configPost(postJson(CFG, { key: 'answer', value: '42', type: 'number' }, true));
    expect(res.status).toBe(201);
    expect((await res.json()).config.value).toBe(42);

    const args = dbMock.appConfig.upsert.mock.calls[0][0];
    expect(args.create).toMatchObject({ key: 'answer', value: 42, type: 'number' });
    expect(args.update).toMatchObject({ value: 42 });
  });

  it('POST returns 500 when the upsert fails', async () => {
    dbMock.appConfig.upsert.mockRejectedValueOnce(new Error('boom'));
    const res = await configPost(postJson(CFG, { key: 'site_mode', value: 'dark', type: 'string' }, true));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to create/update config' });
  });

  it('DELETE validates the key and maps P2025/other failures', async () => {
    expect((await configDelete(req(CFG, { method: 'DELETE' }, true))).status).toBe(400);
    expect((await configDelete(req(`${CFG}?key=${'a'.repeat(201)}`, { method: 'DELETE' }, true))).status).toBe(400);

    dbMock.appConfig.delete.mockRejectedValueOnce(prismaError('P2025'));
    expect((await configDelete(req(`${CFG}?key=missing`, { method: 'DELETE' }, true))).status).toBe(404);

    const ok = await configDelete(req(`${CFG}?key=site_mode`, { method: 'DELETE' }, true));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ success: true });

    dbMock.appConfig.delete.mockRejectedValueOnce(new Error('boom'));
    expect((await configDelete(req(`${CFG}?key=site_mode`, { method: 'DELETE' }, true))).status).toBe(500);
  });
});
