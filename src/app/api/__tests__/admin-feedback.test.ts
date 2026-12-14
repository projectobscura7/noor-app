/**
 * Admin feedback inbox routes.
 *
 *   GET    /api/admin/feedback        list + status counts + filters/pagination
 *   PATCH  /api/admin/feedback/[id]   status/priority triage
 *   DELETE /api/admin/feedback/[id]   remove spam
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

import { GET } from '@/app/api/admin/feedback/route';
import { PATCH, DELETE } from '@/app/api/admin/feedback/[id]/route';
import { db, isDbAvailable } from '@/lib/db';

type FeedbackModel = Record<
  'findMany' | 'findUnique' | 'count' | 'groupBy' | 'update' | 'delete',
  Mock
>;
const feedbackMock = (db as unknown as { feedback: FeedbackModel }).feedback;
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

let ipSequence = 0;
function req(path: string, init: ConstructorParameters<typeof NextRequest>[1] = {}): NextRequest {
  ipSequence += 1;
  const headers = new Headers(init.headers);
  headers.set('x-forwarded-for', `198.51.100.${(ipSequence % 200) + 20}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function jsonReq(path: string, method: 'PATCH', body: unknown): NextRequest {
  return req(path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

const ITEM = {
  id: 'fb-1',
  type: 'BUG',
  title: 'Login button does nothing',
  content: 'Clicked sign in and nothing happened',
  email: 'user@example.com',
  url: '/en/login',
  rating: null,
  status: 'OPEN',
  priority: 2,
  createdAt: '2026-01-02T03:04:05.000Z',
  updatedAt: '2026-01-02T03:04:05.000Z',
  user: { id: 'user-1', email: 'user@example.com', name: 'Test User' },
};

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminMock.mockReturnValue(null);
  mockedIsDbAvailable.mockResolvedValue(true);
  feedbackMock.findMany.mockReset().mockResolvedValue([]);
  feedbackMock.findUnique.mockReset().mockResolvedValue(null);
  feedbackMock.count.mockReset().mockResolvedValue(0);
  feedbackMock.groupBy.mockReset().mockResolvedValue([]);
  feedbackMock.update.mockReset().mockResolvedValue(ITEM);
  feedbackMock.delete.mockReset().mockResolvedValue({ id: ITEM.id });
});

describe('GET /api/admin/feedback', () => {
  it('returns the admin denial without touching the database', async () => {
    requireAdminMock.mockReturnValue(NextResponse.json({ error: 'Unauthorized' }, { status: 401 }));
    const res = await GET(req('/api/admin/feedback'));
    expect(res.status).toBe(401);
    expect(feedbackMock.findMany).not.toHaveBeenCalled();
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    const res = await GET(req('/api/admin/feedback'));
    expect(res.status).toBe(503);
  });

  it('lists feedback with status filters, search and counts', async () => {
    feedbackMock.findMany.mockResolvedValue([ITEM]);
    feedbackMock.count.mockResolvedValue(25);
    feedbackMock.groupBy.mockResolvedValue([
      { status: 'OPEN', _count: { _all: 3 } },
      { status: 'RESOLVED', _count: { _all: 1 } },
    ]);

    const res = await GET(
      req('/api/admin/feedback?status=open&type=bug&search=login&page=2&limit=10')
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(body.items).toEqual([ITEM]);
    expect(body.pagination).toEqual({ page: 2, limit: 10, total: 25, totalPages: 3 });
    expect(body.counts).toEqual({ OPEN: 3, IN_PROGRESS: 0, RESOLVED: 1, CLOSED: 0 });

    expect(feedbackMock.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 10,
        take: 10,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        where: expect.objectContaining({ status: 'OPEN', type: 'BUG' }),
      })
    );
    const where = feedbackMock.findMany.mock.calls[0][0].where;
    expect(where.OR).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ title: { contains: 'login', mode: 'insensitive' } }),
      ])
    );
  });

  it('clamps pagination and ignores unknown filter values', async () => {
    await GET(req('/api/admin/feedback?status=bogus&type=weird&page=0&limit=999'));
    const call = feedbackMock.findMany.mock.calls[0][0];
    expect(call.skip).toBe(0);
    expect(call.take).toBe(100);
    expect(call.where).toEqual({});
  });

  it('returns 500 when the query fails', async () => {
    feedbackMock.findMany.mockRejectedValue(new Error('db down'));
    const res = await GET(req('/api/admin/feedback'));
    expect(res.status).toBe(500);
  });
});

describe('PATCH /api/admin/feedback/[id]', () => {
  it('rejects invalid payloads', async () => {
    const res = await PATCH(
      jsonReq('/api/admin/feedback/fb-1', 'PATCH', { status: 'DONE' }),
      params('fb-1')
    );
    expect(res.status).toBe(400);
    expect(feedbackMock.update).not.toHaveBeenCalled();

    const empty = await PATCH(jsonReq('/api/admin/feedback/fb-1', 'PATCH', {}), params('fb-1'));
    expect(empty.status).toBe(400);
  });

  it('returns 404 when the feedback item no longer exists', async () => {
    const res = await PATCH(
      jsonReq('/api/admin/feedback/missing', 'PATCH', { status: 'RESOLVED' }),
      params('missing')
    );
    expect(res.status).toBe(404);
    expect(feedbackMock.update).not.toHaveBeenCalled();
  });

  it('updates status and priority', async () => {
    feedbackMock.findUnique.mockResolvedValue({ id: 'fb-1' });
    feedbackMock.update.mockResolvedValue({ ...ITEM, status: 'RESOLVED', priority: 1 });

    const res = await PATCH(
      jsonReq('/api/admin/feedback/fb-1', 'PATCH', { status: 'RESOLVED', priority: 1 }),
      params('fb-1')
    );
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(feedbackMock.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'fb-1' },
        data: { status: 'RESOLVED', priority: 1 },
      })
    );
    const body = await res.json();
    expect(body.item.status).toBe('RESOLVED');
  });
});

describe('DELETE /api/admin/feedback/[id]', () => {
  it('returns 404 when the item is already gone', async () => {
    const res = await DELETE(req('/api/admin/feedback/missing', { method: 'DELETE' }), params('missing'));
    expect(res.status).toBe(404);
    expect(feedbackMock.delete).not.toHaveBeenCalled();
  });

  it('deletes an existing item', async () => {
    feedbackMock.findUnique.mockResolvedValue({ id: 'fb-1' });
    const res = await DELETE(req('/api/admin/feedback/fb-1', { method: 'DELETE' }), params('fb-1'));
    expect(res.status).toBe(200);
    expect(feedbackMock.delete).toHaveBeenCalledWith({ where: { id: 'fb-1' } });
  });
});
