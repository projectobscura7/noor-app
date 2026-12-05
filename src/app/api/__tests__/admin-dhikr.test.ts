import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/storage', () => ({
  storageReady: vi.fn(() => true),
}));

vi.mock('@/lib/dhikr-media', () => ({
  inspectDhikrMediaFile: vi.fn(),
  storeDhikrMedia: vi.fn(async () => ({
    mediaKey: 'audio/test.mp3',
    mimeType: 'audio/mpeg',
    mediaSize: 3,
  })),
  deleteDhikrMedia: vi.fn(async () => true),
  dhikrMediaUrl: vi.fn(
    (item: { id: string; mediaKey?: string | null; mediaUrl?: string | null }) =>
      item.mediaKey ? `/api/dhikr/media/${item.id}` : item.mediaUrl ?? null
  ),
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return { ...actual, checkRateLimit: vi.fn(async () => true) };
});

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { storeDhikrMedia, deleteDhikrMedia } from '@/lib/dhikr-media';
import { validateAdminPassword } from '@/lib/admin-auth';
import { GET, POST } from '@/app/api/admin/dhikr/route';
import { PUT, PATCH, DELETE } from '@/app/api/admin/dhikr/[id]/route';

const token = validateAdminPassword('test-admin-password') as string;
const model = db.dhikrContent as any;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function request(path: string, init: NextInit = {}, authed = true) {
  const headers = new Headers(init.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function postForm(form: FormData, authed = true) {
  return request('/api/admin/dhikr', { method: 'POST', body: form }, authed);
}

function textForm(overrides: Record<string, string> = {}) {
  const form = new FormData();
  form.set('type', 'text');
  form.set('title', 'A reading');
  form.set('language', 'en');
  form.set('translation', 'Translation');
  for (const [key, value] of Object.entries(overrides)) form.set(key, value);
  return form;
}

beforeEach(() => {
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  model.findMany.mockResolvedValue([]);
  model.count.mockResolvedValue(0);
  model.findUnique.mockResolvedValue(null);
  model.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    id: 'new-id',
    seedKey: null,
    mediaUrl: null,
    mediaKey: null,
    mimeType: null,
    mediaSize: null,
    createdAt: new Date('2026-12-03T00:00:00Z'),
    updatedAt: new Date('2026-12-03T00:00:00Z'),
    ...data,
  }));
  model.update.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
    id: 'content-1',
    seedKey: 'subhanallah',
    type: 'audio',
    title: 'SubhanAllah',
    description: null,
    language: 'ar',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    translation: 'Glory be to Allah',
    source: 'Sahih Muslim',
    body: null,
    mediaUrl: '/audio/dhikr/subhanallah.mp3',
    mediaKey: null,
    mimeType: 'audio/mpeg',
    mediaSize: null,
    published: true,
    sortOrder: 0,
    createdAt: new Date('2026-12-03T00:00:00Z'),
    updatedAt: new Date('2026-12-03T00:00:00Z'),
    ...data,
  }));
});

describe('admin dhikr', () => {
  it('requires admin authentication', async () => {
    const response = await GET(request('/api/admin/dhikr', {}, false));
    expect(response.status).toBe(401);
  });

  it('creates a text entry and recomputes searchText', async () => {
    const response = await POST(postForm(textForm()));
    expect(response.status).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          type: 'text',
          language: 'en',
          searchText: expect.stringContaining('a reading'),
        }),
      })
    );
  });

  it('rejects invalid types, languages and empty text content', async () => {
    const badType = textForm();
    badType.set('type', 'nope');
    expect((await POST(postForm(badType))).status).toBe(400);

    const badLanguage = textForm({ language: 'fr' });
    expect((await POST(postForm(badLanguage))).status).toBe(400);

    const empty = new FormData();
    empty.set('type', 'text');
    empty.set('title', 'Empty');
    empty.set('language', 'en');
    expect((await POST(postForm(empty))).status).toBe(400);
  });

  it('stores audio media and returns a playable URL', async () => {
    const form = textForm({ type: 'audio', title: 'Audio title' });
    form.delete('translation');
    form.set('file', new File([new Uint8Array([1, 2, 3])], 'test.mp3', { type: 'audio/mpeg' }));

    const response = await POST(postForm(form));
    expect(response.status).toBe(201);
    expect(storeDhikrMedia).toHaveBeenCalled();
    const body = (await response.json()) as { mediaUrl: string; type: string };
    expect(body.type).toBe('audio');
    expect(body.mediaUrl).toBe('/api/dhikr/media/new-id');
  });

  it('assigns collections and featured fields on create', async () => {
    (db.dhikrCollection as any).findMany.mockResolvedValue([{ id: 'c1' }]);
    model.create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
      id: 'new-id',
      seedKey: null,
      mediaUrl: null,
      mediaKey: null,
      mimeType: null,
      mediaSize: null,
      createdAt: new Date('2026-12-03T00:00:00Z'),
      updatedAt: new Date('2026-12-03T00:00:00Z'),
      ...data,
      collections: [{ id: 'c1', name: 'Morning' }],
    }));

    const form = textForm({ featured: 'true', featuredOrder: '5' });
    form.append('collectionIds', 'c1');
    const response = await POST(postForm(form));
    expect(response.status).toBe(201);
    expect(model.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          featured: true,
          featuredOrder: 5,
          collections: { connect: [{ id: 'c1' }] },
        }),
      })
    );
    const body = (await response.json()) as {
      featured: boolean;
      collections: Array<{ id: string }>;
    };
    expect(body.featured).toBe(true);
    expect(body.collections).toEqual([{ id: 'c1', name: 'Morning' }]);
  });

  it('rejects an unknown collection', async () => {
    (db.dhikrCollection as any).findMany.mockResolvedValue([]);
    const form = textForm();
    form.append('collectionIds', 'missing');
    expect((await POST(postForm(form))).status).toBe(400);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('patches only the featured state', async () => {
    model.findUnique.mockResolvedValue({
      id: 'content-1',
      type: 'text',
      featured: false,
      featuredOrder: null,
    });
    model.update.mockResolvedValue({
      id: 'content-1',
      seedKey: null,
      type: 'text',
      title: 'A reading',
      description: null,
      language: 'en',
      arabic: null,
      transliteration: null,
      translation: 'Translation',
      source: null,
      body: null,
      mediaUrl: null,
      mediaKey: null,
      mimeType: null,
      mediaSize: null,
      featured: true,
      featuredOrder: null,
      published: true,
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
      collections: [],
    });

    const response = await PATCH(
      request('/api/admin/dhikr/content-1', {
        method: 'PATCH',
        body: JSON.stringify({ featured: true }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'content-1' }) }
    );
    expect(response.status).toBe(200);
    expect(model.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { featured: true, featuredOrder: null },
      })
    );

    const rejected = await PATCH(
      request('/api/admin/dhikr/content-1', {
        method: 'PATCH',
        body: JSON.stringify({ title: 'nope' }),
        headers: { 'content-type': 'application/json' },
      }),
      { params: Promise.resolve({ id: 'content-1' }) }
    );
    expect(rejected.status).toBe(400);
  });

  it('filters admin search through normalized searchText', async () => {
    const response = await GET(
      request(`/api/admin/dhikr?q=${encodeURIComponent('سُبْحَانَ')}`, {}, true)
    );
    expect(response.status).toBe(200);
    expect(model.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ searchText: { contains: 'سبحان' } }),
      })
    );
  });

  it('updates metadata and deletes stored media', async () => {
    model.findUnique.mockResolvedValue({
      id: 'content-1',
      seedKey: 'subhanallah',
      type: 'audio',
      title: 'SubhanAllah',
      description: null,
      language: 'ar',
      arabic: 'سُبْحَانَ اللَّهِ',
      transliteration: 'SubhanAllah',
      translation: 'Glory be to Allah',
      source: 'Sahih Muslim',
      body: null,
      mediaUrl: '/audio/dhikr/subhanallah.mp3',
      mediaKey: null,
      mimeType: 'audio/mpeg',
      mediaSize: null,
      published: true,
      sortOrder: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const updateForm = textForm({ title: 'Updated title', type: 'audio' });
    updateForm.delete('translation');
    const updated = await PUT(request('/api/admin/dhikr/content-1', { method: 'PUT', body: updateForm }), {
      params: Promise.resolve({ id: 'content-1' }),
    });
    expect(updated.status).toBe(200);
    expect(model.update).toHaveBeenCalled();

    const deleted = await DELETE(
      request('/api/admin/dhikr/content-1', { method: 'DELETE' }),
      { params: Promise.resolve({ id: 'content-1' }) }
    );
    expect(deleted.status).toBe(200);
    expect(deleteDhikrMedia).toHaveBeenCalledWith({
      mediaKey: null,
      mediaUrl: '/audio/dhikr/subhanallah.mp3',
    });
  });

  it('rate limits writes', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    const response = await POST(postForm(textForm()));
    expect(response.status).toBe(429);
  });
});
