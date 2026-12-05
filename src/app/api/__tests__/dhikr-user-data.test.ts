import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

const { ANON_ID } = vi.hoisted(() => ({ ANON_ID: 'anon-test-id' }));

vi.mock('@/lib/anon-id', () => ({
  resolveDataOwner: async (userId: string | null) =>
    userId ? { userId, anonymousId: null } : { userId: null, anonymousId: ANON_ID },
}));

vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: vi.fn(() => '127.0.0.1'),
}));

import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  DELETE as favoritesDelete,
  GET as favoritesGet,
  POST as favoritesPost,
} from '@/app/api/dhikr/favorites/route';
import {
  DELETE as progressDelete,
  GET as progressGet,
  POST as progressPost,
} from '@/app/api/dhikr/progress/route';

const favoritesModel = db.dhikrFavorite as any;
const progressModel = db.dhikrProgress as any;
const contentModel = db.dhikrContent as any;

function request(path: string, init: ConstructorParameters<typeof NextRequest>[1] = {}) {
  return new NextRequest(`http://localhost:3000${path}`, init);
}

function jsonPost(body: unknown) {
  return request('/api/dhikr/favorites', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(getSessionUserId).mockResolvedValue(null);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  favoritesModel.findMany.mockResolvedValue([]);
  favoritesModel.findFirst.mockResolvedValue(null);
  favoritesModel.upsert.mockImplementation(async (args: any) => ({
    contentId: args.where.contentId_userId?.contentId ?? args.where.contentId_anonymousId?.contentId,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }));
  favoritesModel.deleteMany.mockResolvedValue({ count: 0 });
  progressModel.findMany.mockResolvedValue([]);
  progressModel.upsert.mockResolvedValue({ id: 'progress-1' });
  progressModel.deleteMany.mockResolvedValue({ count: 0 });
  contentModel.findFirst.mockResolvedValue({ id: 'content-1' });
});

describe('Dhikr favorites API', () => {
  it('returns 503 when the database is unavailable so local state is not pruned', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const response = await favoritesGet();
    expect(response.status).toBe(503);
  });

  it('scopes reads to the device owner and published content', async () => {
    favoritesModel.findMany.mockResolvedValue([
      { contentId: 'content-1', createdAt: new Date('2026-01-01T00:00:00.000Z') },
    ]);
    const response = await favoritesGet();
    expect(response.status).toBe(200);
    expect(favoritesModel.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: null,
          anonymousId: ANON_ID,
          content: { published: true },
        },
      })
    );
    expect((await response.json()).items).toHaveLength(1);
  });

  it('idempotently upserts a published favorite for a signed-in user', async () => {
    vi.mocked(getSessionUserId).mockResolvedValue('user-1');
    const response = await favoritesPost(
      jsonPost({ contentId: 'content-1', userId: 'attacker' })
    );
    expect(response.status).toBe(200);
    expect(favoritesModel.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { contentId_userId: { contentId: 'content-1', userId: 'user-1' } },
        create: { contentId: 'content-1', userId: 'user-1', anonymousId: null },
      })
    );
  });

  it('rejects invalid content ids and unpublished content', async () => {
    expect((await favoritesPost(jsonPost({ contentId: 'bad id' }))).status).toBe(400);

    contentModel.findFirst.mockResolvedValue(null);
    const response = await favoritesPost(jsonPost({ contentId: 'content-1' }));
    expect(response.status).toBe(404);
  });

  it('deletes only the owner-scoped favorite', async () => {
    const response = await favoritesDelete(
      request('/api/dhikr/favorites?contentId=content-1', { method: 'DELETE' })
    );
    expect(response.status).toBe(200);
    expect(favoritesModel.deleteMany).toHaveBeenCalledWith({
      where: { userId: null, anonymousId: ANON_ID, contentId: 'content-1' },
    });
  });

  it('rate-limits writes', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await favoritesPost(jsonPost({ contentId: 'content-1' }))).status).toBe(429);
  });
});

describe('Dhikr progress API', () => {
  function progressRequest(body: unknown) {
    return request('/api/dhikr/progress', {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    });
  }

  it('returns 503 when the database is unavailable so local state is not pruned', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const response = await progressGet();
    expect(response.status).toBe(503);
  });

  it('clamps a saved position to the duration', async () => {
    const response = await progressPost(
      progressRequest({ contentId: 'content-1', positionSec: 120, durationSec: 60 })
    );
    expect(response.status).toBe(200);
    expect(progressModel.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          contentId: 'content-1',
          positionSec: 60,
          durationSec: 60,
        }),
        update: { positionSec: 60, durationSec: 60 },
      })
    );
  });

  it('rejects unpublished content and invalid bounds', async () => {
    contentModel.findFirst.mockResolvedValue(null);
    expect(
      (
        await progressPost(
          progressRequest({ contentId: 'content-1', positionSec: 1, durationSec: 10 })
        )
      ).status
    ).toBe(404);

    expect(
      (
        await progressPost(
          progressRequest({ contentId: 'content-1', positionSec: -1, durationSec: 10 })
        )
      ).status
    ).toBe(400);
  });

  it('clears the owner-scoped position', async () => {
    const response = await progressDelete(
      request('/api/dhikr/progress?contentId=content-1', { method: 'DELETE' })
    );
    expect(response.status).toBe(200);
    expect(progressModel.deleteMany).toHaveBeenCalledWith({
      where: { userId: null, anonymousId: ANON_ID, contentId: 'content-1' },
    });
  });
});
