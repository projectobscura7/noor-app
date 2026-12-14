/**
 * GET /api/admin/analytics/summary — real database totals marked as limited.
 */
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

const requireAdminMock = vi.hoisted(() => vi.fn(() => null as unknown));
vi.mock('@/lib/api-helpers', () => ({
  requireAdmin: requireAdminMock,
}));

import { GET } from '@/app/api/admin/analytics/summary/route';
import { db, isDbAvailable } from '@/lib/db';

type CountModel = { count: Mock };
const mocked = db as unknown as {
  user: CountModel;
  feedback: CountModel;
  bookmark: CountModel;
  readingProgress: CountModel;
  prayerLog: CountModel;
  dhikrSession: CountModel;
};

function req(): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/analytics/summary');
}

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminMock.mockReturnValue(null);
  vi.mocked(isDbAvailable).mockResolvedValue(true);

  mocked.user.count.mockImplementation(async (args?: { where?: Record<string, unknown> }) => {
    if (!args?.where) return 120;
    if (args.where.createdAt) return 12;
    if (args.where.lastLoginAt) return 34;
    return 0;
  });
  mocked.feedback.count.mockImplementation(async (args?: { where?: Record<string, unknown> }) =>
    args?.where ? 3 : 9
  );
  mocked.bookmark.count.mockResolvedValue(410);
  mocked.readingProgress.count.mockResolvedValue(980);
  mocked.prayerLog.count.mockResolvedValue(56);
  mocked.dhikrSession.count.mockResolvedValue(77);
});

describe('GET /api/admin/analytics/summary', () => {
  it('returns the admin denial without querying the database', async () => {
    requireAdminMock.mockReturnValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
    const res = await GET(req());
    expect(res.status).toBe(401);
    expect(mocked.user.count).not.toHaveBeenCalled();
  });

  it('returns real totals, engagement counts and provider status', async () => {
    const res = await GET(req());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(body).toMatchObject({
      source: 'limited',
      totalUsers: 120,
      signupsLast7d: 12,
      activeUsersLast7d: 34,
      openFeedback: 3,
      totalFeedback: 9,
      engagement: {
        bookmarks: 410,
        versesRead: 980,
        prayerLogs: 56,
        dhikrSessions: 77,
      },
      providerStatus: { ga: false, posthog: false, mixpanel: false },
    });
  });

  it('reports zeros when the database is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.totalUsers).toBe(0);
    expect(body.engagement).toEqual({
      bookmarks: 0,
      versesRead: 0,
      prayerLogs: 0,
      dhikrSessions: 0,
    });
    expect(mocked.user.count).not.toHaveBeenCalled();
  });

  it('reports zeros instead of failing when a query throws', async () => {
    mocked.bookmark.count.mockRejectedValue(new Error('db down'));
    const res = await GET(req());
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.totalUsers).toBe(0);
    expect(body.engagement.bookmarks).toBe(0);
    expect(body.source).toBe('limited');
  });
});
