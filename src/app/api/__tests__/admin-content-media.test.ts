/**
 * Admin content / media / settings / users / jobs / analytics route tests (P5).
 *
 * These six routes were hardened in P2 (zod validation, bounded writes, honest
 * status codes, NO_STORE on admin reads). Every handler is executed directly
 * with `@/lib/db` replaced by the shared in-memory mock and the storage +
 * rate-limit modules mocked at their boundary, so the full request pipeline
 * runs for real: auth -> availability -> rate limit -> validation -> handler.
 *
 * The job-queue suite deliberately exercises the real in-memory queue (it is
 * hermetic — no DB, no network). `afterEach` stops the poll interval so the
 * process exits cleanly, and no processor is ever started, so enqueued jobs
 * stay pending and can be cancelled deterministically.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

vi.mock('@/lib/db', async () => {
  const { createDbMock, createModelMock } = await import('./test-db-mock');
  const base = createDbMock();
  // The sanitized feedback model (analytics) and getDb() (analytics) are not in
  // the shared default mock yet; extend it here without touching production code.
  const db = { ...base.db, feedback: createModelMock() };
  return { ...base, db, getDb: () => db };
});

vi.mock('@/lib/storage', () => ({
  putObject: vi.fn(
    async ({
      folder,
      filename,
      body,
    }: {
      folder: string;
      filename: string;
      body: Buffer;
      contentType?: string;
    }) => ({
      url: `/${folder}/${filename}`,
      driver: 'local',
      size: body.length,
    })
  ),
  deleteObject: vi.fn(async () => true),
  storageDriver: vi.fn(() => 'local'),
  storageReady: vi.fn(() => true),
  storageInfo: vi.fn(() => ({ driver: 'local', ready: true })),
}));

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  // Allowed by default; individual tests flip the next call to `false` to
  // exercise the 429 branch.
  return { ...actual, checkRateLimit: vi.fn(async () => true) };
});

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { putObject, deleteObject } from '@/lib/storage';
import { validateAdminPassword } from '@/lib/admin-auth';
import { getJobQueue } from '@/lib/job-queue';

import { GET as contentGet, POST as contentPost, PUT as contentPut } from '@/app/api/admin/content/route';
import { GET as mediaGet, POST as mediaPost, DELETE as mediaDelete } from '@/app/api/admin/media/route';
import { GET as settingsGet, PUT as settingsPut } from '@/app/api/admin/settings/route';
import { GET as usersGet, PATCH as usersPatch, DELETE as usersDelete } from '@/app/api/admin/users/route';
import { GET as jobsGet, POST as jobsPost, DELETE as jobsDelete } from '@/app/api/admin/jobs/route';
import { GET as analyticsGet } from '@/app/api/admin/analytics/summary/route';

const ADMIN_PASSWORD = 'test-admin-password';
const token = validateAdminPassword(ADMIN_PASSWORD) as string;

// The mocked models are plain vi.fn() bags at runtime; the Prisma types only
// exist at compile time, hence the `any` handles.
const siteContentMock = db.siteContent as any;
const mediaFileMock = db.mediaFile as any;
const userMock = db.user as any;
const feedbackMock = db.feedback as any;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}, authed = false): NextRequest {
  const headers = new Headers(init?.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function jsonReq(path: string, method: string, body: unknown, authed = false): NextRequest {
  return req(
    path,
    { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } },
    authed
  );
}

function postJson(path: string, body: unknown, authed = false): NextRequest {
  return jsonReq(path, 'POST', body, authed);
}

function putJson(path: string, body: unknown, authed = false): NextRequest {
  return jsonReq(path, 'PUT', body, authed);
}

function patchJson(path: string, body: unknown, authed = false): NextRequest {
  return jsonReq(path, 'PATCH', body, authed);
}

const MAX_MEDIA_SIZE = 20 * 1024 * 1024;

function formRequest(path: string, form: FormData, authed = true): NextRequest {
  return req(path, { method: 'POST', body: form }, authed);
}

function makeFile(name: string, type: string, bytes: number[] = [1, 2, 3]): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

/** Fake a File.size for the 20 MB limit without allocating 20 MB. */
function withSize(file: File, size: number): File {
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function fileForm(file: File, folder?: string, alt?: string): FormData {
  const form = new FormData();
  form.set('file', file);
  if (folder !== undefined) form.set('folder', folder);
  if (alt !== undefined) form.set('alt', alt);
  return form;
}

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  // The job-queue singleton schedules a 1s poll interval on enqueue.
  getJobQueue().stop();
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/content
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/content', () => {
  it('returns 401 without auth', async () => {
    expect((await contentGet(req('/api/admin/content'))).status).toBe(401);
  });

  it('serves the default content array with no-store when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await contentGet(req('/api/admin/content', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
    expect(body.length).toBeGreaterThan(0);
    expect(body[0]).toEqual(
      expect.objectContaining({ id: expect.any(String), key: expect.any(String), type: expect.any(String) })
    );
  });

  it('returns DB rows with no-store', async () => {
    const rows = [
      { id: 'c1', key: 'hero_title', value: 'Noor', type: 'text', section: 'hero' },
      { id: 'c2', key: 'hero_subtitle', value: 'Companion', type: 'text', section: 'hero' },
    ];
    siteContentMock.findMany.mockResolvedValueOnce(rows);

    const res = await contentGet(req('/api/admin/content', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(rows);
  });

  it('returns an honest 500 when findMany rejects', async () => {
    siteContentMock.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await contentGet(req('/api/admin/content', {}, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to fetch content');
  });
});

describe('POST /api/admin/content', () => {
  it('returns 401 without auth', async () => {
    expect((await contentPost(postJson('/api/admin/content', { key: 'k', value: 'v' }))).status).toBe(401);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await contentPost(postJson('/api/admin/content', { key: 'k', value: 'v' }, true))).status).toBe(429);
  });

  const invalidBodies: Array<[string, unknown]> = [
    ['a missing key', { value: 'x' }],
    ['invalid key characters', { key: 'bad key!', value: 'x' }],
    ['a value longer than 100000 chars', { key: 'ok_key', value: 'x'.repeat(100_001) }],
    ['an array with more than 1000 entries', { key: 'ok_key', value: Array.from({ length: 1001 }, (_, i) => i) }],
  ];

  it.each(invalidBodies)('returns 400 for %s', async (_name, body) => {
    expect((await contentPost(postJson('/api/admin/content', body, true))).status).toBe(400);
  });

  it('accepts native JSON values now that SiteContent.value is JSONB', async () => {
    // P3 changed the column to JSONB; array defaults from default-content.json
    // must be persistable through the API.
    const res = await contentPost(
      postJson('/api/admin/content', { key: 'features_list', value: [{ title: 'A' }] }, true)
    );
    expect(res.status).toBe(200);
    expect(siteContentMock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({ key: 'features_list', value: [{ title: 'A' }] }),
      })
    );
  });

  it('acknowledges without persisting when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await contentPost(postJson('/api/admin/content', { key: 'hero_title', value: 'Noor' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, persisted: false });
    expect(siteContentMock.upsert).not.toHaveBeenCalled();
  });

  it('upserts a valid item and returns the row', async () => {
    const res = await contentPost(postJson('/api/admin/content', { key: 'hero_title', value: 'Noor' }, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.key).toBe('hero_title');
    expect(body.value).toBe('Noor');
    expect(siteContentMock.upsert).toHaveBeenCalledWith({
      where: { key: 'hero_title' },
      update: { value: 'Noor', type: 'text', section: 'general' },
      create: { key: 'hero_title', value: 'Noor', type: 'text', section: 'general' },
    });
  });

  it('maps any DB error to 503', async () => {
    siteContentMock.upsert.mockRejectedValueOnce(new Error('db down'));

    const res = await contentPost(postJson('/api/admin/content', { key: 'hero_title', value: 'Noor' }, true));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Database not available');
  });
});

describe('PUT /api/admin/content', () => {
  it('returns 401 without auth', async () => {
    expect((await contentPut(putJson('/api/admin/content', { items: [] }))).status).toBe(401);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    const res = await contentPut(putJson('/api/admin/content', { items: [{ key: 'k', value: 'v' }] }, true));
    expect(res.status).toBe(429);
  });

  it('returns 400 for an empty items array', async () => {
    expect((await contentPut(putJson('/api/admin/content', { items: [] }, true))).status).toBe(400);
  });

  it('returns 400 for more than 200 items', async () => {
    const items = Array.from({ length: 201 }, (_, i) => ({ key: `k_${i}`, value: 'v' }));
    expect((await contentPut(putJson('/api/admin/content', { items }, true))).status).toBe(400);
  });

  it('returns 400 for a malformed item', async () => {
    expect(
      (await contentPut(putJson('/api/admin/content', { items: [{ key: 'ok_key' }] }, true))).status
    ).toBe(400);
  });

  it('acknowledges without persisting when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await contentPut(putJson('/api/admin/content', { items: [{ key: 'k', value: 'v' }] }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, persisted: false });
    expect(siteContentMock.upsert).not.toHaveBeenCalled();
  });

  it('upserts every item and reports the count', async () => {
    const items = [
      { key: 'hero_title', value: 'Noor' },
      { key: 'hero_subtitle', value: 'Companion' },
    ];

    const res = await contentPut(putJson('/api/admin/content', { items }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, count: 2 });
    expect(siteContentMock.upsert).toHaveBeenCalledTimes(2);
  });

  it('maps any DB error to 503', async () => {
    siteContentMock.upsert.mockRejectedValueOnce(new Error('db down'));

    const res = await contentPut(putJson('/api/admin/content', { items: [{ key: 'k', value: 'v' }] }, true));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('Database not available');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/media
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/media', () => {
  it('returns 401 without auth', async () => {
    expect((await mediaGet(req('/api/admin/media'))).status).toBe(401);
  });

  it('returns [] with no-store when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await mediaGet(req('/api/admin/media', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual([]);
  });

  it('returns DB rows with no-store', async () => {
    const rows = [{ id: 'm1', filename: 'a.png', url: '/uploads/a.png', mimeType: 'image/png', size: 3 }];
    mediaFileMock.findMany.mockResolvedValueOnce(rows);

    const res = await mediaGet(req('/api/admin/media', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(rows);
  });

  it('returns an honest 500 when findMany rejects', async () => {
    mediaFileMock.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await mediaGet(req('/api/admin/media', {}, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to fetch media');
  });
});

describe('POST /api/admin/media', () => {
  it('returns 401 without auth', async () => {
    expect((await mediaPost(formRequest('/api/admin/media', new FormData(), false))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await mediaPost(formRequest('/api/admin/media', new FormData()))).status).toBe(503);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await mediaPost(formRequest('/api/admin/media', new FormData()))).status).toBe(429);
  });

  it('returns 400 when no file is provided', async () => {
    const res = await mediaPost(formRequest('/api/admin/media', new FormData()));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('No file provided');
  });

  it.each(['../etc', 'etc', '..\\etc'])('returns 400 for the disallowed folder %s', async (folder) => {
    const form = fileForm(makeFile('photo.png', 'image/png'), folder);
    expect((await mediaPost(formRequest('/api/admin/media', form))).status).toBe(400);
  });

  it('returns 400 for a disallowed extension', async () => {
    const form = fileForm(makeFile('malware.exe', 'application/octet-stream'));
    expect((await mediaPost(formRequest('/api/admin/media', form))).status).toBe(400);
  });

  it('returns 400 when the MIME type does not match the extension', async () => {
    const form = fileForm(makeFile('photo.png', 'text/html'));
    expect((await mediaPost(formRequest('/api/admin/media', form))).status).toBe(400);
  });

  it('returns 400 for a file over 20MB (fake File.size)', async () => {
    const form = fileForm(withSize(makeFile('big.png', 'image/png'), MAX_MEDIA_SIZE + 1));
    const request = req('/api/admin/media', { method: 'POST' }, true);
    // Multipart round-tripping rebuilds the File from real bytes and would drop
    // the faked size; hand the route the FormData instance directly instead.
    Object.defineProperty(request, 'formData', { value: async () => form });

    expect((await mediaPost(request)).status).toBe(400);
  });

  it('uploads with a sanitized folder, timestamped filename and MIME, then creates the row', async () => {
    const form = fileForm(makeFile('my photo.png', 'image/png'), '../media', 'A photo');

    const res = await mediaPost(formRequest('/api/admin/media', form));
    expect(res.status).toBe(201);

    // Traversal is stripped to the basename before it reaches the storage driver.
    const call = vi.mocked(putObject).mock.calls[0][0];
    expect(call.folder).toBe('media');
    expect(call.filename).toMatch(/^\d+_my_photo\.png$/);
    expect(call.contentType).toBe('image/png');
    expect(Buffer.isBuffer(call.body)).toBe(true);
    expect(call.body.length).toBe(3);

    const createArgs = mediaFileMock.create.mock.calls[0][0];
    expect(createArgs.data).toMatchObject({
      folder: 'media',
      mimeType: 'image/png',
      size: 3,
      alt: 'A photo',
      filename: expect.stringMatching(/^\d+_my_photo\.png$/),
      url: expect.stringMatching(/^\/media\/\d+_my_photo\.png$/),
    });

    const body = await res.json();
    expect(body.id).toBe('mock-id');
    expect(body.filename).toMatch(/^\d+_my_photo\.png$/);
  });

  it('maps a putObject path-traversal error to 400', async () => {
    vi.mocked(putObject).mockRejectedValueOnce(new Error('Path traversal detected'));
    const form = fileForm(makeFile('photo.png', 'image/png'));

    const res = await mediaPost(formRequest('/api/admin/media', form));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Invalid path');
  });

  it('maps other storage errors to 500', async () => {
    vi.mocked(putObject).mockRejectedValueOnce(new Error('blob upload failed'));
    const form = fileForm(makeFile('photo.png', 'image/png'));

    const res = await mediaPost(formRequest('/api/admin/media', form));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Upload failed');
  });
});

describe('DELETE /api/admin/media', () => {
  it('returns 401 without auth', async () => {
    expect((await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }, true))).status).toBe(503);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }, true))).status).toBe(429);
  });

  it('returns 400 when the id is missing', async () => {
    expect((await mediaDelete(req('/api/admin/media', { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('returns 400 when the id is longer than 64 chars', async () => {
    const id = 'a'.repeat(65);
    expect((await mediaDelete(req(`/api/admin/media?id=${id}`, { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('returns 200 for an unknown id without touching storage', async () => {
    const res = await mediaDelete(req('/api/admin/media?id=missing', { method: 'DELETE' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(deleteObject).not.toHaveBeenCalled();
    expect(mediaFileMock.delete).not.toHaveBeenCalled();
  });

  it('deletes the storage object and the DB row for a known id', async () => {
    mediaFileMock.findUnique.mockResolvedValueOnce({ id: 'm1', url: '/uploads/a.png' });

    const res = await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(deleteObject).toHaveBeenCalledWith('/uploads/a.png');
    expect(mediaFileMock.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });

  it('still returns 200 when the storage object is already gone', async () => {
    mediaFileMock.findUnique.mockResolvedValueOnce({ id: 'm1', url: '/uploads/a.png' });
    vi.mocked(deleteObject).mockResolvedValueOnce(false);

    const res = await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }, true));
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    expect(mediaFileMock.delete).toHaveBeenCalledWith({ where: { id: 'm1' } });
  });

  it('returns 500 for a DB error', async () => {
    mediaFileMock.findUnique.mockRejectedValueOnce(new Error('db down'));

    const res = await mediaDelete(req('/api/admin/media?id=m1', { method: 'DELETE' }, true));
    expect(res.status).toBe(500);
    expect((await res.json()).success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/settings
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/settings', () => {
  it('returns 401 without auth', async () => {
    expect((await settingsGet(req('/api/admin/settings'))).status).toBe(401);
  });

  it('returns DEFAULT_SETTINGS with no-store when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await settingsGet(req('/api/admin/settings', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(body.site_name).toBe('Noor');
    expect(body.primary_color).toBe('#059669');
    expect(body.analytics_enabled).toBe('false');
  });

  it('merges stored settings over the defaults and strips the settings_ prefix', async () => {
    siteContentMock.findMany.mockResolvedValueOnce([
      { key: 'settings_site_name', value: 'X' },
      { key: 'settings_primary_color', value: 123 }, // non-string values are ignored
    ]);

    const res = await settingsGet(req('/api/admin/settings', {}, true));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');

    const body = await res.json();
    expect(body.site_name).toBe('X');
    expect(body.primary_color).toBe('#059669');
    expect(body.site_description).toContain('Islamic companion');
    expect(siteContentMock.findMany).toHaveBeenCalledWith({ where: { section: 'settings' } });
  });

  it('returns an honest 500 when findMany rejects', async () => {
    siteContentMock.findMany.mockRejectedValueOnce(new Error('db down'));

    const res = await settingsGet(req('/api/admin/settings', {}, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to fetch settings');
  });
});

describe('PUT /api/admin/settings', () => {
  it('returns 401 without auth', async () => {
    expect((await settingsPut(putJson('/api/admin/settings', { site_name: 'X' }))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await settingsPut(putJson('/api/admin/settings', { site_name: 'X' }, true))).status).toBe(503);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await settingsPut(putJson('/api/admin/settings', { site_name: 'X' }, true))).status).toBe(429);
  });

  it('returns 400 for a non-string value', async () => {
    expect((await settingsPut(putJson('/api/admin/settings', { site_name: 123 }, true))).status).toBe(400);
  });

  it('returns 400 for invalid key characters', async () => {
    expect((await settingsPut(putJson('/api/admin/settings', { 'bad key': 'x' }, true))).status).toBe(400);
  });

  it('returns 400 for more than 200 keys', async () => {
    const many: Record<string, string> = {};
    for (let i = 0; i < 201; i++) many[`key_${i}`] = 'v';
    expect((await settingsPut(putJson('/api/admin/settings', many, true))).status).toBe(400);
  });

  it('upserts settings with the settings_ prefix and reports the count', async () => {
    const res = await settingsPut(putJson('/api/admin/settings', { site_name: 'Noor 2' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, count: 1 });

    expect(siteContentMock.upsert).toHaveBeenCalledWith({
      where: { key: 'settings_site_name' },
      update: { value: 'Noor 2' },
      create: { key: 'settings_site_name', value: 'Noor 2', type: 'text', section: 'settings' },
    });
  });

  it('returns 500 for a DB error', async () => {
    siteContentMock.upsert.mockRejectedValueOnce(new Error('db down'));

    const res = await settingsPut(putJson('/api/admin/settings', { site_name: 'X' }, true));
    expect(res.status).toBe(500);
    expect((await res.json()).success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/users
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/users', () => {
  it('returns 401 without auth', async () => {
    expect((await usersGet(req('/api/admin/users'))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await usersGet(req('/api/admin/users', {}, true))).status).toBe(503);
  });

  it('clamps pagination/sort/order and builds the search filter', async () => {
    const res = await usersGet(
      req('/api/admin/users?page=0&limit=999&sort=passwordHash&order=bad&search=Ali', {}, true)
    );
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.pagination).toMatchObject({ page: 1, limit: 100, total: 0, totalPages: 0 });

    const args = userMock.findMany.mock.calls[0][0];
    expect(args).toMatchObject({ skip: 0, take: 100, orderBy: { createdAt: 'desc' } });
    expect(args.where).toEqual({
      OR: [
        { email: { contains: 'Ali', mode: 'insensitive' } },
        { name: { contains: 'Ali', mode: 'insensitive' } },
      ],
    });
    expect(userMock.count).toHaveBeenCalledWith({ where: args.where });
  });

  it('returns 500 when count rejects', async () => {
    userMock.count.mockRejectedValueOnce(new Error('db down'));

    const res = await usersGet(req('/api/admin/users', {}, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to fetch users');
  });
});

describe('PATCH /api/admin/users', () => {
  it('returns 401 without auth', async () => {
    expect((await usersPatch(patchJson('/api/admin/users', { id: 'u1', name: 'X' }))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await usersPatch(patchJson('/api/admin/users', { id: 'u1', name: 'X' }, true))).status).toBe(503);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await usersPatch(patchJson('/api/admin/users', { id: 'u1', name: 'X' }, true))).status).toBe(429);
  });

  const invalidBodies: Array<[string, unknown]> = [
    ['a missing id', { name: 'X' }],
    ['an unknown field (passwordHash, strict schema)', { id: 'u1', passwordHash: 'hash' }],
    ['an invalid emailVerified value', { id: 'u1', emailVerified: 'yesterday' }],
  ];

  it.each(invalidBodies)('returns 400 for %s', async (_name, body) => {
    expect((await usersPatch(patchJson('/api/admin/users', body, true))).status).toBe(400);
  });

  it('maps Prisma P2025 to 404', async () => {
    userMock.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: 'test',
      })
    );

    const res = await usersPatch(patchJson('/api/admin/users', { id: 'missing-user' }, true));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('User not found');
  });

  it('updates an existing user and returns it', async () => {
    const res = await usersPatch(patchJson('/api/admin/users', { id: 'u1', name: 'Ali' }, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.user).toBeTruthy();
    expect(userMock.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u1' }, data: expect.objectContaining({ name: 'Ali' }) })
    );
  });

  it('returns 500 for a generic DB error', async () => {
    userMock.update.mockRejectedValueOnce(new Error('db down'));

    const res = await usersPatch(patchJson('/api/admin/users', { id: 'u1', name: 'Ali' }, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to update user');
  });
});

describe('DELETE /api/admin/users', () => {
  it('returns 401 without auth', async () => {
    expect((await usersDelete(req('/api/admin/users?id=u1', { method: 'DELETE' }))).status).toBe(401);
  });

  it('returns 503 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);
    expect((await usersDelete(req('/api/admin/users?id=u1', { method: 'DELETE' }, true))).status).toBe(503);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await usersDelete(req('/api/admin/users?id=u1', { method: 'DELETE' }, true))).status).toBe(429);
  });

  it('returns 400 when the id is missing', async () => {
    expect((await usersDelete(req('/api/admin/users', { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('returns 400 when the id is longer than 64 chars', async () => {
    const id = 'a'.repeat(65);
    expect((await usersDelete(req(`/api/admin/users?id=${id}`, { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('maps Prisma P2025 to 404', async () => {
    userMock.delete.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Record not found', {
        code: 'P2025',
        clientVersion: 'test',
      })
    );

    const res = await usersDelete(req('/api/admin/users?id=missing-user', { method: 'DELETE' }, true));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('User not found');
  });

  it('deletes an existing user', async () => {
    const res = await usersDelete(req('/api/admin/users?id=u1', { method: 'DELETE' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(userMock.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });

  it('returns 500 for a generic DB error', async () => {
    userMock.delete.mockRejectedValueOnce(new Error('db down'));

    const res = await usersDelete(req('/api/admin/users?id=u1', { method: 'DELETE' }, true));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toBe('Failed to delete user');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/jobs (real in-memory queue)
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/jobs', () => {
  it('returns 401 without auth', async () => {
    expect((await jobsGet(req('/api/admin/jobs'))).status).toBe(401);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await jobsGet(req('/api/admin/jobs', {}, true))).status).toBe(429);
  });

  it('returns the queue stats', async () => {
    const res = await jobsGet(req('/api/admin/jobs', {}, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    for (const key of ['pending', 'running', 'completed', 'failed', 'scheduled']) {
      expect(typeof body.stats[key]).toBe('number');
    }
  });
});

describe('POST /api/admin/jobs', () => {
  it('returns 401 without auth', async () => {
    expect((await jobsPost(postJson('/api/admin/jobs', { type: 'cleanup-db', payload: {} }))).status).toBe(401);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    const res = await jobsPost(postJson('/api/admin/jobs', { type: 'cleanup-db', payload: {} }, true));
    expect(res.status).toBe(429);
  });

  it('returns 400 for an unregistered job type', async () => {
    expect((await jobsPost(postJson('/api/admin/jobs', { type: 'bad', payload: {} }, true))).status).toBe(400);
  });

  const badWarmCachePayloads: Array<[string, unknown]> = [
    ['missing urls', {}],
    ['an empty urls array', { urls: [] }],
    ['a relative url', { urls: ['/api/prayer-times'] }],
    ['more than 20 urls', { urls: Array.from({ length: 21 }, (_, i) => `https://example.com/${i}`) }],
  ];

  it.each(badWarmCachePayloads)('returns 400 for warm-cache with %s', async (_name, payload) => {
    expect((await jobsPost(postJson('/api/admin/jobs', { type: 'warm-cache', payload }, true))).status).toBe(400);
  });

  it('returns 400 for a send-email payload without an address', async () => {
    const res = await jobsPost(postJson('/api/admin/jobs', { type: 'send-email', payload: { to: 'not-an-email' } }, true));
    expect(res.status).toBe(400);
  });

  it('enqueues a cleanup-db job', async () => {
    const res = await jobsPost(postJson('/api/admin/jobs', { type: 'cleanup-db', payload: {} }, true));
    expect(res.status).toBe(200);
    expect((await res.json()).jobId).toMatch(/^job_/);
  });

  it('enqueues a valid warm-cache job', async () => {
    const res = await jobsPost(
      postJson('/api/admin/jobs', { type: 'warm-cache', payload: { urls: ['https://example.com/warm'] } }, true)
    );
    expect(res.status).toBe(200);
    expect((await res.json()).jobId).toMatch(/^job_/);
  });
});

describe('DELETE /api/admin/jobs', () => {
  it('returns 401 without auth', async () => {
    expect((await jobsDelete(req('/api/admin/jobs?jobId=x', { method: 'DELETE' }))).status).toBe(401);
  });

  it('returns 429 when the rate limiter denies', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await jobsDelete(req('/api/admin/jobs?jobId=x', { method: 'DELETE' }, true))).status).toBe(429);
  });

  it('returns 400 when jobId is missing', async () => {
    expect((await jobsDelete(req('/api/admin/jobs', { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('returns 400 when jobId is longer than 64 chars', async () => {
    const jobId = 'a'.repeat(65);
    expect((await jobsDelete(req(`/api/admin/jobs?jobId=${jobId}`, { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('returns 404 for an unknown jobId', async () => {
    const res = await jobsDelete(req('/api/admin/jobs?jobId=job_does_not_exist', { method: 'DELETE' }, true));
    expect(res.status).toBe(404);
  });

  it('cancels the jobId just returned by POST', async () => {
    const created = await jobsPost(postJson('/api/admin/jobs', { type: 'cleanup-cache', payload: {} }, true));
    const { jobId } = await created.json();
    expect(jobId).toMatch(/^job_/);

    const res = await jobsDelete(req(`/api/admin/jobs?jobId=${encodeURIComponent(jobId)}`, { method: 'DELETE' }, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// /api/admin/analytics/summary
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/admin/analytics/summary', () => {
  it('returns 401 without auth', async () => {
    expect((await analyticsGet(req('/api/admin/analytics/summary'))).status).toBe(401);
  });

  it('returns limited real aggregates from user and feedback counts', async () => {
    userMock.count.mockResolvedValueOnce(42).mockResolvedValueOnce(7);
    feedbackMock.count.mockResolvedValueOnce(3);

    const res = await analyticsGet(req('/api/admin/analytics/summary', {}, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.source).toBe('limited');
    expect(body.totalUsers).toBe(42);
    expect(body.signupsLast7d).toBe(7);
    expect(body.openFeedback).toBe(3);
    expect(body.providerStatus).toEqual({
      ga: expect.any(Boolean),
      posthog: expect.any(Boolean),
      mixpanel: expect.any(Boolean),
    });
  });

  it('returns zeros with a 200 when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValueOnce(false);

    const res = await analyticsGet(req('/api/admin/analytics/summary', {}, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toMatchObject({ source: 'limited', totalUsers: 0, signupsLast7d: 0, openFeedback: 0 });
    expect(userMock.count).not.toHaveBeenCalled();
  });

  it('returns zeros with a 200 (never 500) when a count rejects', async () => {
    userMock.count.mockRejectedValueOnce(new Error('db down'));

    const res = await analyticsGet(req('/api/admin/analytics/summary', {}, true));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body).toMatchObject({ source: 'limited', totalUsers: 0, signupsLast7d: 0, openFeedback: 0 });
  });
});
