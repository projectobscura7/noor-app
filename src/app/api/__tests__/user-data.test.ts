/**
 * User-data API route integration tests (P5, docs/BACKEND-AUDIT.md §10).
 *
 * Covers the five per-user data routes — bookmarks, collections, progress,
 * prayer-log and dhikr — by importing the handlers and executing the real
 * request pipeline against mocked `@/lib/db`, `@/lib/auth` and
 * `@/lib/rate-limit` modules. Hermetic: no DB, no network, no dev server.
 *
 * Contract asserted here:
 *   - session scoping: userId always comes from the session (never the body)
 *     and anonymous traffic stays in the shared `null` bucket;
 *   - hardening: 429 when the limiter denies, 400 on invalid input,
 *     500 (not a fake 200) when the DB fails, 503 only where the route uses it;
 *   - `NO_STORE` headers on per-user responses, CDN headers on the static catalog.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { createDbMock } from './test-db-mock';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

const { ANON_ID } = vi.hoisted(() => ({ ANON_ID: 'anon-test-id' }));

// The signed device id is minted from a cookie; unit tests run outside a
// request scope, so the resolver is mocked with the same contract the helper
// guarantees: a signed-in user wins, anonymous callers get a stable id.
vi.mock('@/lib/anon-id', () => ({
  resolveDataOwner: async (userId: string | null) =>
    userId ? { userId, anonymousId: null } : { userId: null, anonymousId: ANON_ID },
  getOrCreateAnonymousId: async () => ANON_ID,
  getAnonymousId: vi.fn(async () => ANON_ID),
  ANON_COOKIE_NAME: 'noor_anon',
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: vi.fn(() => '127.0.0.1'),
}));

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { getAnonymousId } from '@/lib/anon-id';
import { POST as claimPost } from '@/app/api/claim/route';
import { GET as bookmarksGet, POST as bookmarksPost, PATCH as bookmarksPatch, DELETE as bookmarksDelete } from '@/app/api/bookmarks/route';
import { GET as collectionsGet, POST as collectionsPost, DELETE as collectionsDelete } from '@/app/api/collections/route';
import { GET as progressGet, POST as progressPost } from '@/app/api/progress/route';
import { POST as progressBulkPost } from '@/app/api/progress/bulk/route';
import { GET as prayerLogGet, POST as prayerLogPost } from '@/app/api/prayer-log/route';
import { GET as dhikrGet, POST as dhikrPost } from '@/app/api/dhikr/route';

/** The mocked `db` object created by `createDbMock` (same instance the routes see). */
type DbMock = ReturnType<typeof createDbMock>['db'];
const dbMock = db as unknown as DbMock;

const checkRateLimitMock = vi.mocked(checkRateLimit);
const getSessionUserIdMock = vi.mocked(getSessionUserId);
const isDbAvailableMock = vi.mocked(isDbAvailable);
const getAnonymousIdMock = vi.mocked(getAnonymousId);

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

function del(path: string): NextRequest {
  return req(path, { method: 'DELETE' });
}

function patchJson(path: string, body: unknown): NextRequest {
  return req(path, {
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

const IP = '127.0.0.1';

beforeEach(() => {
  vi.restoreAllMocks();
  // Defaults for every test; individual tests override with *Once mocks.
  checkRateLimitMock.mockResolvedValue(true);
  getSessionUserIdMock.mockResolvedValue(null);
  isDbAvailableMock.mockResolvedValue(true);
  getAnonymousIdMock.mockResolvedValue(ANON_ID);
});

// ---------------------------------------------------------------------------
// bookmarks
// ---------------------------------------------------------------------------

describe('GET /api/bookmarks', () => {
  it('returns an empty list with no-store when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await bookmarksGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.bookmark.findMany).not.toHaveBeenCalled();
  });

  it('returns 500 (not a fake empty list) when findMany rejects', async () => {
    dbMock.bookmark.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await bookmarksGet();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to load bookmarks' });
  });

  it('scopes the query to the session user', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await bookmarksGet();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.bookmark.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', anonymousId: null } })
    );
  });

  it('scopes anonymous reads to the signed device id (no cross-user leak)', async () => {
    getSessionUserIdMock.mockResolvedValue(null);

    await bookmarksGet();

    expect(dbMock.bookmark.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: null, anonymousId: ANON_ID } })
    );
  });
});

describe('POST /api/bookmarks', () => {
  it('returns 429 when the rate limiter denies the request (limit 30)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Too many requests' });
    expect(checkRateLimitMock).toHaveBeenCalledWith(`bookmarks:${IP}`, { limit: 30 });
    expect(dbMock.bookmark.create).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('returns 400 for surah 0/115, ayah 0, a note over 2000 chars and a collectionId over 64 chars', async () => {
    const bodies = [
      { surahNumber: 0, ayahNumber: 1 },
      { surahNumber: 115, ayahNumber: 1 },
      { surahNumber: 1, ayahNumber: 0 },
      { surahNumber: 1, ayahNumber: 1, note: 'x'.repeat(2001) },
      { surahNumber: 1, ayahNumber: 1, collectionId: 'c'.repeat(65) },
    ];

    for (const body of bodies) {
      expect((await bookmarksPost(postJson('/api/bookmarks', body))).status).toBe(400);
    }
    expect(dbMock.bookmark.create).not.toHaveBeenCalled();
  });

  it('returns 400 for a collectionId the caller does not own, without creating', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findFirst.mockResolvedValueOnce(null);

    const authed = await bookmarksPost(
      postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1, collectionId: 'col-1' })
    );

    expect(authed.status).toBe(400);
    expect(await authed.json()).toEqual({ error: 'Invalid collectionId' });
    expect(dbMock.bookmarkCollection.findFirst).toHaveBeenLastCalledWith({
      where: { id: 'col-1', userId: 'user-1', anonymousId: null },
    });

    // Anonymous visitors may only target null-bucket collections — never a
    // logged-in user's collection.
    getSessionUserIdMock.mockResolvedValue(null);
    dbMock.bookmarkCollection.findFirst.mockResolvedValueOnce(null);

    const anon = await bookmarksPost(
      postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1, collectionId: 'user-col' })
    );

    expect(anon.status).toBe(400);
    expect(await anon.json()).toEqual({ error: 'Invalid collectionId' });
    expect(dbMock.bookmarkCollection.findFirst).toHaveBeenLastCalledWith({
      where: { id: 'user-col', userId: null, anonymousId: ANON_ID },
    });
    expect(dbMock.bookmark.create).not.toHaveBeenCalled();
  });

  it('creates with the session userId and coerces surah/ayah from strings', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await bookmarksPost(
      postJson('/api/bookmarks', { surahNumber: '2', ayahNumber: '255', note: 'n' })
    );

    expect(res.status).toBe(201);
    expect(dbMock.bookmark.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'user-1', surahNumber: 2, ayahNumber: 255, note: 'n' }),
      })
    );

    // Anonymous creates land in the signed device bucket (userId never taken
    // from the body, and never the shared null bucket).
    getSessionUserIdMock.mockResolvedValue(null);

    const anon = await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 }));

    expect(anon.status).toBe(201);
    expect(dbMock.bookmark.create).toHaveBeenLastCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: null, anonymousId: ANON_ID }),
      })
    );
  });

  it('returns the existing bookmark on retry without creating a duplicate', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findFirst.mockResolvedValueOnce({
      id: 'existing',
      userId: 'user-1',
      anonymousId: null,
      surahNumber: 1,
      ayahNumber: 1,
      collectionId: null,
    });

    const res = await bookmarksPost(
      postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 })
    );

    expect(res.status).toBe(200);
    expect((await res.json()).id).toBe('existing');
    expect(dbMock.bookmark.create).not.toHaveBeenCalled();
  });

  it('returns 500 when the create fails', async () => {
    dbMock.bookmark.create.mockRejectedValueOnce(new Error('boom'));

    const res = await bookmarksPost(postJson('/api/bookmarks', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to create bookmark' });
  });
});

describe('DELETE /api/bookmarks', () => {
  it('returns 429 when the rate limiter denies the request (limit 30)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await bookmarksDelete(del('/api/bookmarks?id=b1'));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`bookmarks-del:${IP}`, { limit: 30 });
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    expect((await bookmarksDelete(del('/api/bookmarks?id=b1'))).status).toBe(503);
  });

  it('returns 400 when no id and no valid surah/ayah are supplied', async () => {
    const paths = [
      '/api/bookmarks',
      '/api/bookmarks?surah=0&ayah=1',
      '/api/bookmarks?surah=1', // missing ayah
      '/api/bookmarks?surah=115&ayah=1',
      '/api/bookmarks?surah=x&ayah=1',
    ];

    for (const path of paths) {
      expect((await bookmarksDelete(del(path))).status).toBe(400);
    }
    expect(dbMock.bookmark.delete).not.toHaveBeenCalled();
    expect(dbMock.bookmark.deleteMany).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id and for an id owned by another user', async () => {
    dbMock.bookmark.findUnique.mockResolvedValueOnce(null);

    const unknown = await bookmarksDelete(del('/api/bookmarks?id=b1'));
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: 'Bookmark not found' });

    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockResolvedValueOnce({ id: 'b2', userId: 'user-2', anonymousId: null });

    // 404 (not 403) so the route does not confirm the resource exists.
    const foreign = await bookmarksDelete(del('/api/bookmarks?id=b2'));
    expect(foreign.status).toBe(404);
    expect(dbMock.bookmark.delete).not.toHaveBeenCalled();
  });

  it('deletes an owned bookmark by id and returns success', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockResolvedValueOnce({ id: 'b1', userId: 'user-1', anonymousId: null });

    const res = await bookmarksDelete(del('/api/bookmarks?id=b1'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(dbMock.bookmark.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
  });

  it('deletes legacy surah/ayah matches with deleteMany scoped to the user', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await bookmarksDelete(del('/api/bookmarks?surah=2&ayah=255'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(dbMock.bookmark.deleteMany).toHaveBeenCalledWith({
      where: { surahNumber: 2, ayahNumber: 255, userId: 'user-1', anonymousId: null },
    });
  });

  it('allows anonymous visitors to delete only their own device-scoped rows', async () => {
    getSessionUserIdMock.mockResolvedValue(null);
    dbMock.bookmark.findUnique.mockResolvedValueOnce({
      id: 'b-anon',
      userId: null,
      anonymousId: ANON_ID,
    });

    const res = await bookmarksDelete(del('/api/bookmarks?id=b-anon'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
  });

  it('refuses to delete an anonymous row owned by another device', async () => {
    getSessionUserIdMock.mockResolvedValue(null);
    dbMock.bookmark.findUnique.mockResolvedValueOnce({
      id: 'b-other',
      userId: null,
      anonymousId: 'someone-elses-device',
    });

    const res = await bookmarksDelete(del('/api/bookmarks?id=b-other'));

    expect(res.status).toBe(404);
    expect(dbMock.bookmark.delete).not.toHaveBeenCalled();
  });

  it('returns 500 when the delete fails', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockRejectedValueOnce(new Error('boom'));

    const res = await bookmarksDelete(del('/api/bookmarks?id=b1'));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to delete bookmark' });
  });
});

describe('PATCH /api/bookmarks', () => {
  it('returns 429 when the rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await bookmarksPatch(patchJson('/api/bookmarks?id=b1', { note: 'x' }));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`bookmarks-patch:${IP}`, { limit: 30 });
  });

  it('returns 404 for an unknown or foreign bookmark', async () => {
    dbMock.bookmark.findUnique.mockResolvedValueOnce(null);
    expect((await bookmarksPatch(patchJson('/api/bookmarks?id=b1', { note: 'x' }))).status).toBe(404);

    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockResolvedValueOnce({ id: 'b2', userId: 'user-2', anonymousId: null });
    expect((await bookmarksPatch(patchJson('/api/bookmarks?id=b2', { note: 'x' }))).status).toBe(404);
    expect(dbMock.bookmark.update).not.toHaveBeenCalled();
  });

  it('updates the note on an owned bookmark', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockResolvedValueOnce({
      id: 'b1',
      userId: 'user-1',
      anonymousId: null,
      surahNumber: 2,
      ayahNumber: 255,
      collectionId: null,
      note: null,
    });
    dbMock.bookmark.update.mockResolvedValueOnce({ id: 'b1', note: 'updated' });

    const res = await bookmarksPatch(patchJson('/api/bookmarks?id=b1', { note: 'updated' }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'b1', note: 'updated' });
    expect(dbMock.bookmark.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'b1' }, data: { note: 'updated' } })
    );
  });

  it('merges into the existing row when moving onto an occupied collection slot', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmark.findUnique.mockResolvedValueOnce({
      id: 'b1',
      userId: 'user-1',
      anonymousId: null,
      surahNumber: 2,
      ayahNumber: 255,
      collectionId: null,
      note: 'source note',
    });
    dbMock.bookmarkCollection.findFirst.mockResolvedValueOnce({ id: 'c1', userId: 'user-1' });
    dbMock.bookmark.findFirst.mockResolvedValueOnce({
      id: 'b2',
      userId: 'user-1',
      surahNumber: 2,
      ayahNumber: 255,
      collectionId: 'c1',
      note: 'existing note',
    });
    dbMock.bookmark.update.mockResolvedValueOnce({ id: 'b2', note: 'source note' });

    const res = await bookmarksPatch(
      patchJson('/api/bookmarks?id=b1', { collectionId: 'c1' })
    );

    expect(res.status).toBe(200);
    expect(dbMock.bookmark.delete).toHaveBeenCalledWith({ where: { id: 'b1' } });
    expect(dbMock.bookmark.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'b2' } })
    );
  });

  it('rejects an empty patch body', async () => {
    const res = await bookmarksPatch(patchJson('/api/bookmarks?id=b1', {}));

    expect(res.status).toBe(400);
    expect(dbMock.bookmark.update).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// collections
// ---------------------------------------------------------------------------

describe('GET /api/collections', () => {
  it('returns an empty list with no-store when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await collectionsGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.bookmarkCollection.findMany).not.toHaveBeenCalled();
  });

  it('returns 500 when findMany rejects', async () => {
    dbMock.bookmarkCollection.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await collectionsGet();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to load collections' });
  });

  it('scopes the query to the session user (and the null bucket anonymously)', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await collectionsGet();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.bookmarkCollection.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', anonymousId: null } })
    );

    getSessionUserIdMock.mockResolvedValue(null);
    await collectionsGet();
    expect(dbMock.bookmarkCollection.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { userId: null, anonymousId: ANON_ID } })
    );
  });
});

describe('POST /api/collections', () => {
  it('returns 429 when the rate limiter denies the request (limit 20)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await collectionsPost(postJson('/api/collections', { name: 'Favourites' }));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`collections:${IP}`, { limit: 20 });
    expect(dbMock.bookmarkCollection.create).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await collectionsPost(postJson('/api/collections', { name: 'Favourites' }));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('returns 400 for a blank name, a name over 100 chars and a bad color', async () => {
    const bodies = [
      { name: '   ' },
      { name: 'x'.repeat(101) },
      { name: 'Favourites', color: 'red' },
    ];

    for (const body of bodies) {
      expect((await collectionsPost(postJson('/api/collections', body))).status).toBe(400);
    }
    expect(dbMock.bookmarkCollection.create).not.toHaveBeenCalled();
  });

  it('creates with the session userId and the default color when omitted', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await collectionsPost(postJson('/api/collections', { name: 'Favourites' }));

    expect(res.status).toBe(201);
    expect(dbMock.bookmarkCollection.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'user-1', name: 'Favourites', color: '#059669' }),
      })
    );
  });

  it('returns the existing collection on retry without creating a duplicate', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findFirst.mockResolvedValueOnce({
      id: 'existing-col',
      userId: 'user-1',
      anonymousId: null,
      name: 'Favourites',
    });

    const res = await collectionsPost(
      postJson('/api/collections', { name: 'Favourites' })
    );

    expect(res.status).toBe(200);
    expect((await res.json()).id).toBe('existing-col');
    expect(dbMock.bookmarkCollection.create).not.toHaveBeenCalled();
  });

  it('returns 500 when the create fails', async () => {
    dbMock.bookmarkCollection.create.mockRejectedValueOnce(new Error('boom'));

    const res = await collectionsPost(postJson('/api/collections', { name: 'Favourites' }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to create collection' });
  });
});

describe('DELETE /api/collections', () => {
  it('returns 429 when the rate limiter denies the request', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await collectionsDelete(del('/api/collections?id=col-1'));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(
      `collections-del:${IP}`,
      expect.objectContaining({ limit: 20 })
    );
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    expect((await collectionsDelete(del('/api/collections?id=col-1'))).status).toBe(503);
  });

  it('returns 400 when the id is missing or longer than 64 chars', async () => {
    expect((await collectionsDelete(del('/api/collections'))).status).toBe(400);
    expect((await collectionsDelete(del(`/api/collections?id=${'x'.repeat(65)}`))).status).toBe(400);
    expect(dbMock.bookmarkCollection.delete).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id and for another user\'s collection', async () => {
    dbMock.bookmarkCollection.findUnique.mockResolvedValueOnce(null);

    const unknown = await collectionsDelete(del('/api/collections?id=missing'));
    expect(unknown.status).toBe(404);
    expect(await unknown.json()).toEqual({ error: 'Collection not found' });

    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findUnique.mockResolvedValueOnce({ id: 'col-2', userId: 'user-2', anonymousId: null });

    const foreign = await collectionsDelete(del('/api/collections?id=col-2'));
    expect(foreign.status).toBe(404);
    expect(dbMock.bookmarkCollection.delete).not.toHaveBeenCalled();
  });

  it('deletes an owned collection and returns success', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findUnique.mockResolvedValueOnce({ id: 'col-1', userId: 'user-1', anonymousId: null });

    const res = await collectionsDelete(del('/api/collections?id=col-1'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(dbMock.bookmarkCollection.delete).toHaveBeenCalledWith({ where: { id: 'col-1' } });
  });

  it('merges into an uncollected duplicate instead of violating the unique index', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findUnique.mockResolvedValueOnce({ id: 'col-1', userId: 'user-1', anonymousId: null });
    dbMock.bookmark.findMany
      .mockResolvedValueOnce([
        { id: 'b-in-col', surahNumber: 2, ayahNumber: 255, note: 'note from collection' },
      ])
      .mockResolvedValueOnce([
        { id: 'b-uncollected', surahNumber: 2, ayahNumber: 255, note: null },
      ]);

    const res = await collectionsDelete(del('/api/collections?id=col-1'));

    expect(res.status).toBe(200);
    expect(dbMock.bookmark.update).toHaveBeenCalledWith({
      where: { id: 'b-uncollected' },
      data: { note: 'note from collection' },
    });
    expect(dbMock.bookmark.delete).toHaveBeenCalledWith({ where: { id: 'b-in-col' } });
    expect(dbMock.bookmarkCollection.delete).toHaveBeenCalledWith({ where: { id: 'col-1' } });
  });

  it('uncategorizes collection bookmarks with no uncollected duplicate', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findUnique.mockResolvedValueOnce({ id: 'col-1', userId: 'user-1', anonymousId: null });
    dbMock.bookmark.findMany
      .mockResolvedValueOnce([
        { id: 'b1', surahNumber: 1, ayahNumber: 1, note: null },
      ])
      .mockResolvedValueOnce([]);

    const res = await collectionsDelete(del('/api/collections?id=col-1'));

    expect(res.status).toBe(200);
    expect(dbMock.bookmark.update).toHaveBeenCalledWith({
      where: { id: 'b1' },
      data: { collectionId: null },
    });
    expect(dbMock.bookmark.delete).not.toHaveBeenCalled();
  });

  it('returns 500 when the delete fails', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.bookmarkCollection.findUnique.mockRejectedValueOnce(new Error('boom'));

    const res = await collectionsDelete(del('/api/collections?id=col-1'));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to delete collection' });
  });
});

// ---------------------------------------------------------------------------
// progress
// ---------------------------------------------------------------------------

describe('GET /api/progress', () => {
  it('returns an empty list with no-store when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await progressGet();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.readingProgress.findMany).not.toHaveBeenCalled();
  });

  it('returns 500 when findMany rejects', async () => {
    dbMock.readingProgress.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await progressGet();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to load progress' });
  });

  it('scopes the query to the session user (and the null bucket anonymously)', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await progressGet();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.readingProgress.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', anonymousId: null } })
    );

    getSessionUserIdMock.mockResolvedValue(null);
    await progressGet();
    expect(dbMock.readingProgress.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { userId: null, anonymousId: ANON_ID } })
    );
  });
});

describe('POST /api/progress', () => {
  it('returns 429 when the rate limiter denies the request (limit 60)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await progressPost(postJson('/api/progress', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`progress:${IP}`, { limit: 60 });
  });

  it('returns 503 when the DB is unavailable (not a fake success)', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await progressPost(postJson('/api/progress', { surahNumber: 2, ayahNumber: 255 }));

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('returns 400 for surah 0/115 and ayah 0', async () => {
    const bodies = [
      { surahNumber: 0, ayahNumber: 1 },
      { surahNumber: 115, ayahNumber: 1 },
      { surahNumber: 1, ayahNumber: 0 },
    ];

    for (const body of bodies) {
      expect((await progressPost(postJson('/api/progress', body))).status).toBe(400);
    }
    expect(dbMock.readingProgress.create).not.toHaveBeenCalled();
  });

  it('atomically upserts progress on the user compound key and lastRead as user-<id>', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await progressPost(postJson('/api/progress', { surahNumber: 2, ayahNumber: 255 }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(dbMock.readingProgress.upsert).toHaveBeenCalledWith({
      where: {
        surahNumber_ayahNumber_userId: { surahNumber: 2, ayahNumber: 255, userId: 'user-1' },
      },
      create: expect.objectContaining({ userId: 'user-1', anonymousId: null, surahNumber: 2, ayahNumber: 255 }),
      update: { readAt: expect.any(Date) },
    });
    expect(dbMock.readingProgress.findFirst).not.toHaveBeenCalled();
    expect(dbMock.readingProgress.create).not.toHaveBeenCalled();
    expect(dbMock.lastRead.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-user-1' },
        create: expect.objectContaining({ id: 'user-user-1', userId: 'user-1', anonymousId: null }),
      })
    );
  });

  it('upserts anonymous progress on the non-null anonymousId key (race-safe)', async () => {
    getSessionUserIdMock.mockResolvedValue(null);

    const res = await progressPost(postJson('/api/progress', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(200);
    expect(dbMock.readingProgress.upsert).toHaveBeenLastCalledWith({
      where: {
        surahNumber_ayahNumber_anonymousId: {
          surahNumber: 1,
          ayahNumber: 1,
          anonymousId: ANON_ID,
        },
      },
      create: expect.objectContaining({ userId: null, anonymousId: ANON_ID, surahNumber: 1, ayahNumber: 1 }),
      update: { readAt: expect.any(Date) },
    });
  });

  it('upserts the anonymous lastRead per device, not a shared singleton', async () => {
    getSessionUserIdMock.mockResolvedValue(null);

    const res = await progressPost(postJson('/api/progress', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(200);
    expect(dbMock.lastRead.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: `anon-${ANON_ID}` },
        create: expect.objectContaining({
          id: `anon-${ANON_ID}`,
          userId: null,
          anonymousId: ANON_ID,
        }),
      })
    );
  });

  it('returns 500 when the write fails', async () => {
    dbMock.readingProgress.upsert.mockRejectedValueOnce(new Error('boom'));

    const res = await progressPost(postJson('/api/progress', { surahNumber: 1, ayahNumber: 1 }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to save progress' });
  });
});

describe('POST /api/progress/bulk', () => {
  it('returns 429 when the rate limiter denies the request (limit 30)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await progressBulkPost(
      postJson('/api/progress/bulk', { verses: [{ surahNumber: 1, ayahNumber: 1 }] })
    );

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`progress-bulk:${IP}`, { limit: 30 });
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await progressBulkPost(
      postJson('/api/progress/bulk', { verses: [{ surahNumber: 1, ayahNumber: 1 }] })
    );

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('rejects empty, oversized, out-of-range and unknown-field payloads', async () => {
    const many = Array.from({ length: 501 }, (_, index) => ({
      surahNumber: 1,
      ayahNumber: index + 1,
    }));
    const bodies = [
      { verses: [] },
      { verses: many },
      { verses: [{ surahNumber: 0, ayahNumber: 1 }] },
      { verses: [{ surahNumber: 115, ayahNumber: 1 }] },
      { verses: [{ surahNumber: 1, ayahNumber: 0 }] },
      { verses: [{ surahNumber: 1, ayahNumber: 1 }], extra: true },
    ];

    for (const body of bodies) {
      expect((await progressBulkPost(postJson('/api/progress/bulk', body))).status).toBe(400);
    }
    expect(dbMock.readingProgress.createMany).not.toHaveBeenCalled();
  });

  it('creates deduplicated rows for the session user with skipDuplicates', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await progressBulkPost(
      postJson('/api/progress/bulk', {
        verses: [
          { surahNumber: 2, ayahNumber: 255 },
          { surahNumber: 2, ayahNumber: 255 },
          { surahNumber: 1, ayahNumber: 1 },
        ],
      })
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ success: true, received: 2 });
    expect(dbMock.readingProgress.createMany).toHaveBeenCalledWith({
      data: [
        { userId: 'user-1', anonymousId: null, surahNumber: 2, ayahNumber: 255 },
        { userId: 'user-1', anonymousId: null, surahNumber: 1, ayahNumber: 1 },
      ],
      skipDuplicates: true,
    });
  });

  it('scopes anonymous bulk rows to the signed device id', async () => {
    const res = await progressBulkPost(
      postJson('/api/progress/bulk', { verses: [{ surahNumber: 1, ayahNumber: 1 }] })
    );

    expect(res.status).toBe(200);
    expect(dbMock.readingProgress.createMany).toHaveBeenCalledWith({
      data: [{ userId: null, anonymousId: ANON_ID, surahNumber: 1, ayahNumber: 1 }],
      skipDuplicates: true,
    });
  });

  it('returns 500 when createMany fails', async () => {
    dbMock.readingProgress.createMany.mockRejectedValueOnce(new Error('boom'));

    const res = await progressBulkPost(
      postJson('/api/progress/bulk', { verses: [{ surahNumber: 1, ayahNumber: 1 }] })
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to save read history' });
  });
});

// ---------------------------------------------------------------------------
// prayer-log
// ---------------------------------------------------------------------------

describe('GET /api/prayer-log', () => {
  it('returns 400 for an invalid from/to date format', async () => {
    expect((await prayerLogGet(req('/api/prayer-log?from=not-a-date'))).status).toBe(400);
    expect((await prayerLogGet(req('/api/prayer-log?to=01-01-2026'))).status).toBe(400);
    expect(dbMock.prayerLog.findMany).not.toHaveBeenCalled();
  });

  it('returns an empty list with no-store when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await prayerLogGet(req('/api/prayer-log?from=2026-01-01'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.prayerLog.findMany).not.toHaveBeenCalled();
  });

  it('turns from/to into date gte/lte and scopes to the session user', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await prayerLogGet(req('/api/prayer-log?from=2026-01-01&to=2026-01-31'));

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.prayerLog.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-1',
        anonymousId: null,
        date: { gte: '2026-01-01', lte: '2026-01-31' },
      },
      orderBy: { date: 'desc' },
    });
  });

  it('scopes anonymous reads to the signed device id', async () => {
    getSessionUserIdMock.mockResolvedValue(null);

    await prayerLogGet(req('/api/prayer-log'));

    expect(dbMock.prayerLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: null, anonymousId: ANON_ID } })
    );
  });

  it('returns 500 when findMany rejects', async () => {
    dbMock.prayerLog.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await prayerLogGet(req('/api/prayer-log'));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to fetch prayer log' });
  });
});

describe('POST /api/prayer-log', () => {
  it('returns 429 when the rate limiter denies the request (limit 30)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01' }));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`prayer-log:${IP}`, { limit: 30 });
  });

  it('returns 200 { success, persisted: false } when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01', fajr: true }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, persisted: false });
  });

  it('returns 400 for a bad date, an unknown prayer key (strict) and a non-boolean value', async () => {
    const bodies = [
      { date: 'yesterday' },
      { date: '2026-01-01', tahajjud: true },
      { date: '2026-01-01', fajr: 'yes' },
    ];

    for (const body of bodies) {
      expect((await prayerLogPost(postJson('/api/prayer-log', body))).status).toBe(400);
    }
    expect(dbMock.prayerLog.create).not.toHaveBeenCalled();
    expect(dbMock.prayerLog.update).not.toHaveBeenCalled();
  });

  it('atomically upserts the anonymous day on the non-null anonymousId key', async () => {
    const res = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01', fajr: true }));

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.prayerLog.upsert).toHaveBeenCalledWith({
      where: { date_anonymousId: { date: '2026-01-01', anonymousId: ANON_ID } },
      create: expect.objectContaining({
        userId: null,
        anonymousId: ANON_ID,
        date: '2026-01-01',
        fajr: true,
        dhuhr: false,
        asr: false,
        maghrib: false,
        isha: false,
      }),
      update: { fajr: true },
    });
    expect(dbMock.prayerLog.findFirst).not.toHaveBeenCalled();
    expect(dbMock.prayerLog.create).not.toHaveBeenCalled();
  });

  it('atomically upserts a signed-in user\'s day on the userId key', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01', isha: true }));

    expect(res.status).toBe(200);
    expect(dbMock.prayerLog.upsert).toHaveBeenLastCalledWith({
      where: { date_userId: { date: '2026-01-01', userId: 'user-1' } },
      create: expect.objectContaining({ userId: 'user-1', anonymousId: null, isha: true }),
      update: { isha: true },
    });
  });

  it('round-trips voluntary prayers, Quran pages and a trimmed note', async () => {
    const res = await prayerLogPost(
      postJson('/api/prayer-log', {
        date: '2026-01-01',
        fajr: true,
        sunnah: 4,
        quranPages: 6,
        notes: '  good day  ',
      })
    );

    expect(res.status).toBe(200);
    expect(dbMock.prayerLog.upsert).toHaveBeenCalledWith({
      where: { date_anonymousId: { date: '2026-01-01', anonymousId: ANON_ID } },
      create: expect.objectContaining({
        sunnah: 4,
        quranPages: 6,
        notes: 'good day',
      }),
      update: { fajr: true, sunnah: 4, quranPages: 6, notes: 'good day' },
    });
  });

  it('rejects negative, fractional or oversized details', async () => {
    const bodies = [
      { date: '2026-01-01', sunnah: -1 },
      { date: '2026-01-01', sunnah: 1.5 },
      { date: '2026-01-01', quranPages: 1001 },
      { date: '2026-01-01', notes: 'x'.repeat(2001) },
    ];

    for (const body of bodies) {
      expect((await prayerLogPost(postJson('/api/prayer-log', body))).status).toBe(400);
    }
    expect(dbMock.prayerLog.upsert).not.toHaveBeenCalled();
  });

  it('returns 500 when the write fails', async () => {
    dbMock.prayerLog.upsert.mockRejectedValueOnce(new Error('boom'));

    const res = await prayerLogPost(postJson('/api/prayer-log', { date: '2026-01-01' }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to save prayer log' });
  });
});

// ---------------------------------------------------------------------------
// dhikr
// ---------------------------------------------------------------------------

describe('GET /api/dhikr', () => {
  it('returns the six-type catalog with CDN cache headers by default', async () => {
    const res = await dhikrGet(req('/api/dhikr'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.types).toHaveLength(6);
    expect(body.sessions).toBeUndefined();
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
    expect(dbMock.dhikrSession.findMany).not.toHaveBeenCalled();
  });

  it('returns a degraded, no-store sessions payload when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await dhikrGet(req('/api/dhikr?sessions=1'));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.types).toHaveLength(6);
    expect(body.sessions).toEqual([]);
    expect(body.degraded).toBe(true);
    // A sessions request must never be publicly cacheable.
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.dhikrSession.findMany).not.toHaveBeenCalled();
  });

  it('returns 400 for an invalid date when sessions are requested', async () => {
    const res = await dhikrGet(req('/api/dhikr?sessions=1&date=01-01-2026'));

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid date format (YYYY-MM-DD)' });
    expect(dbMock.dhikrSession.findMany).not.toHaveBeenCalled();
  });

  it('returns 500 — never a silent cacheable catalog — when findMany rejects', async () => {
    dbMock.dhikrSession.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await dhikrGet(req('/api/dhikr?sessions=1'));

    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toEqual({ error: 'Failed to load dhikr sessions' });
    expect(body.types).toBeUndefined();
  });

  it('scopes sessions to { userId, date } and marks the response no-store', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.dhikrSession.findMany.mockResolvedValueOnce([{ id: 's1' }]);

    const res = await dhikrGet(req('/api/dhikr?sessions=1&date=2026-01-01'));

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(dbMock.dhikrSession.findMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', anonymousId: null, date: '2026-01-01' },
      orderBy: { createdAt: 'desc' },
    });
    const body = await res.json();
    expect(body.types).toHaveLength(6);
    expect(body.sessions).toEqual([{ id: 's1' }]);
  });

  it('scopes anonymous sessions to the signed device id', async () => {
    getSessionUserIdMock.mockResolvedValue(null);

    await dhikrGet(req('/api/dhikr?sessions=1'));

    expect(dbMock.dhikrSession.findMany).toHaveBeenCalledWith({
      where: { userId: null, anonymousId: ANON_ID },
      orderBy: { createdAt: 'desc' },
    });
  });
});

describe('POST /api/dhikr', () => {
  it('returns 429 when the rate limiter denies the request (limit 60)', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await dhikrPost(postJson('/api/dhikr', { type: 'subhanallah', count: 33 }));

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith(`dhikr:${IP}`, { limit: 60 });
    expect(dbMock.dhikrSession.create).not.toHaveBeenCalled();
  });

  it('returns 200 { success, persisted: false } when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await dhikrPost(postJson('/api/dhikr', { type: 'subhanallah', count: 33 }));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, persisted: false });
  });

  it('returns 400 for an invalid type, count 0/10001/non-numeric and a bad date', async () => {
    const bodies = [
      { type: 'evil', count: 1 },
      { type: 'subhanallah', count: 0 },
      { type: 'subhanallah', count: 10001 },
      { type: 'subhanallah', count: 'abc' },
      { type: 'subhanallah', count: 1, date: '01-01-2026' },
    ];

    for (const body of bodies) {
      expect((await dhikrPost(postJson('/api/dhikr', body))).status).toBe(400);
    }
    expect(dbMock.dhikrSession.create).not.toHaveBeenCalled();
  });

  it('creates with a numeric count/target, session userId and clamped target', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await dhikrPost(
      postJson('/api/dhikr', { type: 'subhanallah', count: '33', target: 1e9, date: '2026-01-01' })
    );

    expect(res.status).toBe(201);
    expect(dbMock.dhikrSession.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        anonymousId: null,
        type: 'subhanallah',
        count: 33,
        target: 10000,
        date: '2026-01-01',
      },
    });

    // Fractional counts floor; the target is clamped to the 1..10000 range.
    const clamped = await dhikrPost(
      postJson('/api/dhikr', { type: 'alhamdulillah', count: 33.9, target: 0, date: '2026-01-01' })
    );

    expect(clamped.status).toBe(201);
    expect(dbMock.dhikrSession.create).toHaveBeenLastCalledWith({
      data: expect.objectContaining({ count: 33, target: 1 }),
    });
  });

  it('upserts on the client id for a signed-in user, making retries idempotent', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const res = await dhikrPost(
      postJson('/api/dhikr', {
        clientId: 'dhikr-123-abc',
        type: 'subhanallah',
        count: 33,
        target: 33,
        date: '2026-01-01',
      })
    );

    expect(res.status).toBe(201);
    expect(dbMock.dhikrSession.upsert).toHaveBeenCalledWith({
      where: { userId_clientId: { userId: 'user-1', clientId: 'dhikr-123-abc' } },
      create: expect.objectContaining({
        userId: 'user-1',
        anonymousId: null,
        clientId: 'dhikr-123-abc',
        type: 'subhanallah',
        count: 33,
      }),
      update: {},
    });
    expect(dbMock.dhikrSession.create).not.toHaveBeenCalled();
  });

  it('upserts on the anonymous owner key when signed out', async () => {
    const res = await dhikrPost(
      postJson('/api/dhikr', {
        clientId: 'dhikr-456-def',
        type: 'astaghfirullah',
        count: 100,
        target: 100,
      })
    );

    expect(res.status).toBe(201);
    expect(dbMock.dhikrSession.upsert).toHaveBeenCalledWith({
      where: { anonymousId_clientId: { anonymousId: ANON_ID, clientId: 'dhikr-456-def' } },
      create: expect.objectContaining({
        userId: null,
        anonymousId: ANON_ID,
        clientId: 'dhikr-456-def',
        type: 'astaghfirullah',
      }),
      update: {},
    });
  });

  it('rejects an invalid client id', async () => {
    const bodies = [
      { clientId: 'has spaces', type: 'subhanallah', count: 33 },
      { clientId: '', type: 'subhanallah', count: 33 },
      { clientId: 'x'.repeat(101), type: 'subhanallah', count: 33 },
      { clientId: 42, type: 'subhanallah', count: 33 },
    ];

    for (const body of bodies) {
      expect((await dhikrPost(postJson('/api/dhikr', body))).status).toBe(400);
    }
    expect(dbMock.dhikrSession.create).not.toHaveBeenCalled();
    expect(dbMock.dhikrSession.upsert).not.toHaveBeenCalled();
  });

  it('returns 500 when the create fails', async () => {
    dbMock.dhikrSession.create.mockRejectedValueOnce(new Error('boom'));

    const res = await dhikrPost(postJson('/api/dhikr', { type: 'subhanallah', count: 33 }));

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to save dhikr session' });
  });
});

// ---------------------------------------------------------------------------
// anonymous → account claim
// ---------------------------------------------------------------------------

describe('POST /api/claim', () => {
  it('returns 401 when there is no session', async () => {
    const res = await claimPost();

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Authentication required' });
    expect(dbMock.$transaction).not.toHaveBeenCalled();
  });

  it('returns 429 after the per-user hourly limit', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await claimPost();

    expect(res.status).toBe(429);
    expect(checkRateLimitMock).toHaveBeenCalledWith('claim:user-1', {
      limit: 5,
      windowMs: 60 * 60 * 1000,
    });
  });

  it('returns 503 when the DB is unavailable', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    isDbAvailableMock.mockResolvedValue(false);

    const res = await claimPost();

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
  });

  it('returns zero counts without opening a transaction when there is no anonymous cookie', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    getAnonymousIdMock.mockResolvedValueOnce(null);

    const res = await claimPost();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      success: true,
      claimed: {
        collections: 0,
        bookmarks: 0,
        progress: 0,
        prayerLogs: 0,
        dhikrSessions: 0,
        dhikrFavorites: 0,
        dhikrProgress: 0,
        lastRead: 0,
      },
    });
    expect(dbMock.$transaction).not.toHaveBeenCalled();
  });

  it('re-owns every anonymous row and moves the resume position', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const collection = {
      id: 'ac1',
      name: 'Favorites',
      description: null,
      color: '#059669',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const bookmark = {
      id: 'ab1',
      surahNumber: 1,
      ayahNumber: 1,
      collectionId: 'ac1',
      note: 'device note',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const progress = {
      id: 'ap1',
      surahNumber: 2,
      ayahNumber: 255,
      readAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const prayer = {
      id: 'apl1',
      date: '2026-12-01',
      fajr: true,
      dhuhr: false,
      asr: false,
      maghrib: false,
      isha: false,
      sunnah: 2,
      quranPages: 3,
      notes: 'device',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const dhikr = {
      id: 'ad1',
      clientId: 'dhikr-123',
      type: 'subhanallah',
      count: 33,
      target: 33,
      date: '2026-12-01',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const lastRead = {
      id: `anon-${ANON_ID}`,
      surahNumber: 1,
      ayahNumber: 1,
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };

    dbMock.bookmarkCollection.findMany
      .mockResolvedValueOnce([collection])
      .mockResolvedValueOnce([]);
    dbMock.bookmark.findMany.mockResolvedValueOnce([bookmark]).mockResolvedValueOnce([]);
    dbMock.readingProgress.findMany.mockResolvedValueOnce([progress]).mockResolvedValueOnce([]);
    dbMock.prayerLog.findMany.mockResolvedValueOnce([prayer]).mockResolvedValueOnce([]);
    dbMock.dhikrSession.findMany.mockResolvedValueOnce([dhikr]).mockResolvedValueOnce([]);
    dbMock.lastRead.findFirst.mockResolvedValueOnce(lastRead);
    dbMock.lastRead.findUnique.mockResolvedValueOnce(null);

    const res = await claimPost();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      claimed: {
        collections: 1,
        bookmarks: 1,
        progress: 1,
        prayerLogs: 1,
        dhikrSessions: 1,
        dhikrFavorites: 0,
        dhikrProgress: 0,
        lastRead: 1,
      },
    });
    expect(dbMock.bookmarkCollection.update).toHaveBeenCalledWith({
      where: { id: 'ac1' },
      data: { userId: 'user-1', anonymousId: null },
    });
    expect(dbMock.bookmark.update).toHaveBeenCalledWith({
      where: { id: 'ab1' },
      data: { userId: 'user-1', anonymousId: null, collectionId: 'ac1' },
    });
    expect(dbMock.readingProgress.update).toHaveBeenCalledWith({
      where: { id: 'ap1' },
      data: { userId: 'user-1', anonymousId: null },
    });
    expect(dbMock.prayerLog.update).toHaveBeenCalledWith({
      where: { id: 'apl1' },
      data: { userId: 'user-1', anonymousId: null },
    });
    expect(dbMock.dhikrSession.update).toHaveBeenCalledWith({
      where: { id: 'ad1' },
      data: { userId: 'user-1', anonymousId: null },
    });
    expect(dbMock.lastRead.update).toHaveBeenCalledWith({
      where: { id: `anon-${ANON_ID}` },
      data: { id: 'user-user-1', userId: 'user-1', anonymousId: null },
    });
    expect(dbMock.bookmark.delete).not.toHaveBeenCalled();
    expect(dbMock.bookmarkCollection.delete).not.toHaveBeenCalled();
  });

  it('merges duplicates instead of violating the partial unique indexes', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');

    const anonCollection = {
      id: 'ac1',
      name: 'Favorites',
      description: null,
      color: '#059669',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userCollection = { ...anonCollection, id: 'uc1', userId: 'user-1', anonymousId: null };
    const anonBookmark = {
      id: 'ab1',
      surahNumber: 1,
      ayahNumber: 1,
      collectionId: 'ac1',
      note: 'device note',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userBookmark = {
      ...anonBookmark,
      id: 'ub1',
      collectionId: 'uc1',
      note: null,
      userId: 'user-1',
      anonymousId: null,
    };
    const anonProgress = {
      id: 'ap1',
      surahNumber: 1,
      ayahNumber: 1,
      readAt: new Date('2026-12-02T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userProgress = {
      ...anonProgress,
      id: 'up1',
      readAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: 'user-1',
      anonymousId: null,
    };
    const anonPrayer = {
      id: 'apl1',
      date: '2026-12-01',
      fajr: true,
      dhuhr: true,
      asr: false,
      maghrib: false,
      isha: false,
      sunnah: 4,
      quranPages: 5,
      notes: 'device',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      updatedAt: new Date('2026-12-02T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userPrayer = {
      ...anonPrayer,
      id: 'upl1',
      fajr: false,
      dhuhr: false,
      notes: 'account',
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: 'user-1',
      anonymousId: null,
    };
    const anonDhikr = {
      id: 'ad1',
      clientId: 'dhikr-123',
      type: 'subhanallah',
      count: 33,
      target: 33,
      date: '2026-12-01',
      createdAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userDhikr = { ...anonDhikr, id: 'ud1', userId: 'user-1', anonymousId: null };
    const anonLastRead = {
      id: `anon-${ANON_ID}`,
      surahNumber: 1,
      ayahNumber: 1,
      updatedAt: new Date('2026-12-01T09:00:00.000Z'),
      userId: null,
      anonymousId: ANON_ID,
    };
    const userLastRead = {
      ...anonLastRead,
      id: 'user-user-1',
      updatedAt: new Date('2026-12-02T09:00:00.000Z'),
      userId: 'user-1',
      anonymousId: null,
    };

    dbMock.bookmarkCollection.findMany
      .mockResolvedValueOnce([anonCollection])
      .mockResolvedValueOnce([userCollection]);
    dbMock.bookmark.findMany.mockResolvedValueOnce([anonBookmark]).mockResolvedValueOnce([userBookmark]);
    dbMock.readingProgress.findMany.mockResolvedValueOnce([anonProgress]).mockResolvedValueOnce([userProgress]);
    dbMock.prayerLog.findMany.mockResolvedValueOnce([anonPrayer]).mockResolvedValueOnce([userPrayer]);
    dbMock.dhikrSession.findMany.mockResolvedValueOnce([anonDhikr]).mockResolvedValueOnce([userDhikr]);
    dbMock.lastRead.findFirst.mockResolvedValueOnce(anonLastRead);
    dbMock.lastRead.findUnique.mockResolvedValueOnce(userLastRead);

    const res = await claimPost();

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      claimed: {
        collections: 1,
        bookmarks: 0,
        progress: 0,
        prayerLogs: 0,
        dhikrSessions: 0,
        dhikrFavorites: 0,
        dhikrProgress: 0,
        lastRead: 1,
      },
    });

    // The duplicate collection is deleted after its bookmark moves.
    expect(dbMock.bookmarkCollection.update).not.toHaveBeenCalled();
    expect(dbMock.bookmarkCollection.delete).toHaveBeenCalledWith({ where: { id: 'ac1' } });

    // The account bookmark gains the device note, then the duplicate goes.
    expect(dbMock.bookmark.update).toHaveBeenCalledWith({
      where: { id: 'ub1' },
      data: { note: 'device note' },
    });
    expect(dbMock.bookmark.delete).toHaveBeenCalledWith({ where: { id: 'ab1' } });

    // Newer device progress upgrades the account row.
    expect(dbMock.readingProgress.update).toHaveBeenCalledWith({
      where: { id: 'up1' },
      data: { readAt: anonProgress.readAt },
    });
    expect(dbMock.readingProgress.delete).toHaveBeenCalledWith({ where: { id: 'ap1' } });

    // The newer device prayer day wins; the account keeps its row id.
    expect(dbMock.prayerLog.update).toHaveBeenCalledWith({
      where: { id: 'upl1' },
      data: expect.objectContaining({ fajr: true, dhuhr: true, notes: 'device' }),
    });
    expect(dbMock.prayerLog.delete).toHaveBeenCalledWith({ where: { id: 'apl1' } });

    // A retried dhikr clientId the account already owns is discarded.
    expect(dbMock.dhikrSession.update).not.toHaveBeenCalled();
    expect(dbMock.dhikrSession.delete).toHaveBeenCalledWith({ where: { id: 'ad1' } });

    // The account's newer resume position is kept.
    expect(dbMock.lastRead.update).not.toHaveBeenCalled();
    expect(dbMock.lastRead.delete).toHaveBeenCalledWith({ where: { id: `anon-${ANON_ID}` } });
  });

  it('returns 500 when the transaction fails', async () => {
    getSessionUserIdMock.mockResolvedValue('user-1');
    dbMock.$transaction.mockRejectedValueOnce(new Error('boom'));

    const res = await claimPost();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to claim anonymous data' });
  });
});
