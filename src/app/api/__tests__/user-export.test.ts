/**
 * GET /api/auth/user/export — authenticated account data export.
 *
 * The handler is executed against the shared in-memory Prisma mock and a
 * mocked NextAuth session, so auth gating, rate limiting, query scoping and
 * the response contract all run for real.
 */
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(),
}));

import { db, isDbAvailable } from '@/lib/db';
import { GET } from '@/app/api/auth/user/export/route';

type ModelMock = Record<'findMany' | 'findFirst' | 'findUnique', Mock>;
const dbMock = db as unknown as Record<string, ModelMock>;

type ServerSession = Awaited<ReturnType<typeof getServerSession>>;

function sessionFor(id: string): ServerSession {
  return {
    user: { id, email: 'user@example.com', name: 'Test User' },
    expires: '2099-01-01T00:00:00.000Z',
  } as unknown as ServerSession;
}

function req(path = '/api/auth/user/export'): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    headers: { 'x-forwarded-for': '198.51.100.10' },
  });
}

let userCounter = 0;
function uniqueUser(): string {
  userCounter += 1;
  return `export-user-${userCounter}`;
}

const USER_ROW = {
  id: 'user-1',
  email: 'user@example.com',
  name: 'Test User',
  image: null,
  emailVerified: new Date('2026-01-02T03:04:05.000Z'),
  provider: 'credentials',
  preferences: { theme: 'dark' },
  twoFactorEnabled: false,
  rememberMe: false,
  createdAt: new Date('2025-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T03:04:05.000Z'),
  lastLoginAt: new Date('2026-01-02T03:04:05.000Z'),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getServerSession).mockReset();
  vi.mocked(getServerSession).mockResolvedValue(null);
  vi.mocked(isDbAvailable).mockResolvedValue(true);

  for (const model of [
    'user',
    'bookmark',
    'bookmarkCollection',
    'readingProgress',
    'lastRead',
    'prayerLog',
    'dhikrSession',
    'dhikrFavorite',
    'dhikrProgress',
    'readingPlan',
    'feedback',
  ]) {
    const mock = dbMock[model];
    mock.findMany.mockReset().mockResolvedValue([]);
    mock.findFirst.mockReset().mockResolvedValue(null);
    mock.findUnique.mockReset().mockResolvedValue(null);
  }
});

describe('GET /api/auth/user/export', () => {
  it('returns 401 without a session', async () => {
    const res = await GET(req());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 503 when the database is unavailable', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(uniqueUser()));
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const res = await GET(req());
    expect(res.status).toBe(503);
  });

  it('returns 404 when the session points at a deleted user', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(uniqueUser()));
    const res = await GET(req());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
  });

  it('exports the authenticated user data as a downloadable JSON attachment', async () => {
    const userId = uniqueUser();
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(userId));
    dbMock.user.findUnique.mockResolvedValue({ ...USER_ROW, id: userId });
    dbMock.bookmark.findMany.mockResolvedValue([
      { id: 'bm-1', surahNumber: 1, ayahNumber: 1, collectionId: null, note: 'note', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ]);
    dbMock.bookmarkCollection.findMany.mockResolvedValue([
      { id: 'col-1', name: 'Favorites', description: null, color: '#059669', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
    ]);
    dbMock.readingProgress.findMany.mockResolvedValue([
      { surahNumber: 1, ayahNumber: 2, readAt: '2026-01-02T00:00:00.000Z' },
    ]);
    dbMock.lastRead.findFirst.mockResolvedValue({
      surahNumber: 1,
      ayahNumber: 2,
      updatedAt: '2026-01-02T00:00:00.000Z',
    });
    dbMock.prayerLog.findMany.mockResolvedValue([
      { date: '2026-01-02', fajr: true, dhuhr: false, asr: false, maghrib: false, isha: false, sunnah: 2, quranPages: 4, notes: 'good day', updatedAt: '2026-01-02T00:00:00.000Z' },
    ]);
    dbMock.dhikrSession.findMany.mockResolvedValue([
      { clientId: 'c-1', type: 'subhanallah', count: 33, target: 33, date: '2026-01-02', createdAt: '2026-01-02T00:00:00.000Z' },
    ]);
    dbMock.dhikrFavorite.findMany.mockResolvedValue([
      { contentId: 'd-1', createdAt: '2026-01-02T00:00:00.000Z' },
    ]);
    dbMock.dhikrProgress.findMany.mockResolvedValue([
      { contentId: 'd-1', positionSec: 12, durationSec: 60, updatedAt: '2026-01-02T00:00:00.000Z' },
    ]);
    dbMock.readingPlan.findUnique.mockResolvedValue({
      planDays: 30,
      startedAt: '2026-01-01T00:00:00.000Z',
      endedAt: null,
      completedDays: [1, 2],
      updatedAt: '2026-01-02T00:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    dbMock.feedback.findMany.mockResolvedValue([
      { id: 'fb-1', type: 'BUG', title: 'Issue', content: 'Details', rating: null, status: 'OPEN', createdAt: '2026-01-02T00:00:00.000Z' },
    ]);

    const res = await GET(req());
    expect(res.status).toBe(200);

    const disposition = res.headers.get('content-disposition') ?? '';
    expect(disposition).toMatch(/^attachment; filename="noor-data-export-\d{4}-\d{2}-\d{2}\.json"$/);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toContain('application/json');

    const body = await res.json();
    expect(body.formatVersion).toBe(1);
    expect(new Date(body.exportedAt).toISOString()).toBe(body.exportedAt);
    expect(body.account.email).toBe('user@example.com');
    expect(body.data.bookmarks).toHaveLength(1);
    expect(body.data.collections[0].name).toBe('Favorites');
    expect(body.data.readingProgress).toHaveLength(1);
    expect(body.data.lastRead.surahNumber).toBe(1);
    expect(body.data.prayerLogs[0].notes).toBe('good day');
    expect(body.data.dhikrSessions[0].count).toBe(33);
    expect(body.data.dhikrFavorites).toHaveLength(1);
    expect(body.data.dhikrProgress[0].positionSec).toBe(12);
    expect(body.data.readingPlan.completedDays).toEqual([1, 2]);
    expect(body.data.feedback[0].title).toBe('Issue');
    expect(body.counts).toEqual({
      bookmarks: 1,
      collections: 1,
      readingProgress: 1,
      prayerLogs: 1,
      dhikrSessions: 1,
      dhikrFavorites: 1,
      dhikrProgress: 1,
      feedback: 1,
    });

    // Every collection query is scoped to the session user, and secrets /
    // push subscriptions are never read or returned.
    for (const model of [
      'bookmark',
      'bookmarkCollection',
      'readingProgress',
      'prayerLog',
      'dhikrSession',
      'dhikrFavorite',
      'dhikrProgress',
    ]) {
      expect(dbMock[model].findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId } })
      );
    }
    expect(dbMock.lastRead.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId } })
    );
    expect(dbMock.pushSubscription.findMany).not.toHaveBeenCalled();
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('twoFactorSecret');
    expect(serialized).not.toContain('providerAccountId');
    expect(serialized).not.toContain('pushSubscriptions');
  });

  it('rate-limits repeated exports per user', async () => {
    const userId = uniqueUser();
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(userId));
    dbMock.user.findUnique.mockResolvedValue({ ...USER_ROW, id: userId });

    for (let i = 0; i < 3; i++) {
      const res = await GET(req());
      expect(res.status).toBe(200);
    }
    const limited = await GET(req());
    expect(limited.status).toBe(429);
  });

  it('returns 500 when a data query fails', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor(uniqueUser()));
    dbMock.bookmark.findMany.mockRejectedValue(new Error('db down'));
    const res = await GET(req());
    expect(res.status).toBe(500);
  });
});
