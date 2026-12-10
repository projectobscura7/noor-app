import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

const requireAdminMock = vi.hoisted(() => vi.fn(() => null as unknown));
vi.mock('@/lib/api-helpers', () => ({
  requireAdmin: requireAdminMock,
}));

import { GET } from '@/app/api/admin/export/route';
import { db, isDbAvailable } from '@/lib/db';

const mockedDb = db as unknown as { user: { findMany: Mock } };
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

const USERS = [
  {
    id: 'u1',
    email: 'jane@example.org',
    name: 'Doe, Jane',
    provider: 'credentials',
    emailVerified: new Date('2026-01-02T03:04:05.000Z'),
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    lastLoginAt: new Date('2026-02-01T00:00:00.000Z'),
    _count: { bookmarks: 3, prayerLogs: 4, dhikrSessions: 5, blogPosts: 6 },
  },
  {
    id: 'u2',
    email: 'omar@example.org',
    name: null,
    provider: null,
    emailVerified: null,
    createdAt: new Date('2026-01-03T00:00:00.000Z'),
    lastLoginAt: null,
    _count: { bookmarks: 0, prayerLogs: 0, dhikrSessions: 0, blogPosts: 0 },
  },
];

function req(path = '/api/admin/export'): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`);
}

beforeEach(() => {
  requireAdminMock.mockReturnValue(null);
  mockedIsDbAvailable.mockResolvedValue(true);
  mockedDb.user.findMany.mockResolvedValue(USERS);
});

describe('GET /api/admin/export', () => {
  it('returns the admin denial when the session is missing', async () => {
    requireAdminMock.mockReturnValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));

    const res = await GET(req());
    expect(res.status).toBe(401);
    expect(mockedDb.user.findMany).not.toHaveBeenCalled();
  });

  it('rejects an unknown export type', async () => {
    const res = await GET(req('/api/admin/export?type=secrets'));
    expect(res.status).toBe(400);
  });

  it('returns a BOM-prefixed CSV attachment with escaped cells', async () => {
    const res = await GET(req('/api/admin/export?type=users'));

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-disposition')).toMatch(
      /^attachment; filename="noor-users-\d{4}-\d{2}-\d{2}\.csv"$/
    );

    // Response.text() strips a leading BOM, so assert the raw bytes.
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const body = new TextDecoder().decode(bytes.slice(3));
    const lines = body.trimEnd().split('\r\n');
    expect(lines[0]).toBe(
      'id,email,name,provider,email_verified,created_at,last_login_at,bookmarks,prayer_logs,dhikr_sessions,blog_posts'
    );
    expect(lines[1]).toBe(
      'u1,jane@example.org,"Doe, Jane",credentials,2026-01-02T03:04:05.000Z,2026-01-01T00:00:00.000Z,2026-02-01T00:00:00.000Z,3,4,5,6'
    );
    expect(lines[2]).toBe(
      'u2,omar@example.org,,,,2026-01-03T00:00:00.000Z,,0,0,0,0'
    );

    expect(mockedDb.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 10_000, orderBy: { createdAt: 'desc' } })
    );
  });

  it('quotes a name containing a quote or line break', async () => {
    mockedDb.user.findMany.mockResolvedValue([
      { ...USERS[0], name: 'Line\n"Break"' },
    ]);

    const body = await (await GET(req('/api/admin/export?type=users'))).text();
    expect(body).toContain('"Line\n""Break"""');
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    expect((await GET(req())).status).toBe(503);
  });

  it('returns 500 when the query fails', async () => {
    mockedDb.user.findMany.mockRejectedValue(new Error('boom'));
    expect((await GET(req())).status).toBe(500);
  });
});
