import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return { ...actual, checkRateLimit: vi.fn(async () => true) };
});

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateAdminPassword } from '@/lib/admin-auth';
import {
  GET as collectionsGet,
  POST as collectionsPost,
} from '@/app/api/admin/dhikr/collections/route';
import {
  DELETE as collectionDelete,
  PUT as collectionPut,
} from '@/app/api/admin/dhikr/collections/[id]/route';

const token = validateAdminPassword('test-admin-password') as string;
const model = db.dhikrCollection as any;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function request(path: string, init: NextInit = {}, authed = true) {
  const headers = new Headers(init.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function jsonBody(body: unknown) {
  return {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  } satisfies NextInit;
}

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'collection-1',
    name: 'Morning',
    normalizedName: 'morning',
    description: null,
    sortOrder: 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    _count: { items: 2 },
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  model.findMany.mockResolvedValue([row()]);
  model.findUnique.mockResolvedValue(null);
  model.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
    row({ ...data, _count: { items: 0 } })
  );
  model.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) =>
    row({ ...data })
  );
  model.delete.mockResolvedValue({ id: 'collection-1' });
});

describe('admin Dhikr collections API', () => {
  it('requires admin auth', async () => {
    expect((await collectionsGet(request('/api/admin/dhikr/collections', {}, false))).status).toBe(401);
  });

  it('returns collections with item counts', async () => {
    const response = await collectionsGet(request('/api/admin/dhikr/collections'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: Array<{ itemCount: number }> };
    expect(body.items[0].itemCount).toBe(2);
  });

  it('creates a collection with a normalized unique name', async () => {
    const response = await collectionsPost(
      request(
        '/api/admin/dhikr/collections',
        jsonBody({ name: '  Morning   Adhkar ', sortOrder: 3 })
      )
    );
    expect(response.status).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Morning Adhkar',
          normalizedName: 'morning adhkar',
          sortOrder: 3,
        }),
      })
    );
  });

  it('rejects invalid collection payloads', async () => {
    const response = await collectionsPost(
      request('/api/admin/dhikr/collections', jsonBody({ name: '' }))
    );
    expect(response.status).toBe(400);
  });

  it('updates and deletes an existing collection', async () => {
    model.findUnique.mockResolvedValue(row());
    const put = await collectionPut(
      request(
        '/api/admin/dhikr/collections/collection-1',
        {
          method: 'PUT',
          body: JSON.stringify({ name: 'Evening', description: 'Evening adhkar' }),
          headers: { 'content-type': 'application/json' },
        }
      ),
      { params: Promise.resolve({ id: 'collection-1' }) }
    );
    expect(put.status).toBe(200);

    const del = await collectionDelete(
      request('/api/admin/dhikr/collections/collection-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'collection-1' }) }
    );
    expect(del.status).toBe(200);
    expect(model.delete).toHaveBeenCalledWith({ where: { id: 'collection-1' } });
  });

  it('returns 404 for an unknown collection', async () => {
    const response = await collectionDelete(
      request('/api/admin/dhikr/collections/missing', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'missing' }) }
    );
    expect(response.status).toBe(404);
  });
});
