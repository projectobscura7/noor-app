/**
 * Admin API route integration tests (Phase D5, docs/BACKEND-AUDIT.md §10).
 *
 * Guarantees covered for every admin route:
 *   - without a Bearer token → 401 (Phase A4 hardening),
 *   - with a valid signed token → the documented happy-path/validation status.
 *
 * Credentials come from `vitest.config.ts` test env (ADMIN_PASSWORD/SECRET), the
 * same way production reads them from the environment.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

vi.mock('@/lib/seed-helpers', () => ({
  ensureCuratedEbooks: vi.fn(async () => undefined),
  ensureEditions: vi.fn(async () => undefined),
  ensureVersePool: vi.fn(async () => undefined),
}));

import { validateAdminPassword } from '@/lib/admin-auth';
import { GET as contentGet, POST as contentPost } from '@/app/api/admin/content/route';
import { GET as ebooksGet, POST as ebooksPost } from '@/app/api/admin/ebooks/route';
import { PUT as ebookPut, DELETE as ebookDelete } from '@/app/api/admin/ebooks/[id]/route';
import { GET as mediaGet, DELETE as mediaDelete } from '@/app/api/admin/media/route';
import { GET as editionsGet, POST as editionsPost, DELETE as editionsDelete } from '@/app/api/admin/editions/route';
import { GET as settingsGet, PUT as settingsPut } from '@/app/api/admin/settings/route';
import { GET as statsGet } from '@/app/api/admin/stats/route';
import { POST as adminAuthPost } from '@/app/api/admin/auth/route';

const ADMIN_PASSWORD = 'test-admin-password';
const token = validateAdminPassword(ADMIN_PASSWORD) as string;

function req(path: string, init: ConstructorParameters<typeof NextRequest>[1] = {}, authed = false): NextRequest {
  const headers = new Headers(init?.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function postJson(path: string, body: unknown, authed = false): NextRequest {
  return req(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, authed);
}

const notFoundParams = { params: Promise.resolve({ id: 'missing-id' }) };

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('admin auth token', () => {
  it('is issued for the configured test password (precondition for the suite)', () => {
    expect(token).toMatch(/^noor\.\d+\.[0-9a-f]{64}$/);
  });
});

describe('admin routes reject unauthenticated requests', () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ['GET /api/admin/content', () => contentGet(req('/api/admin/content'))],
    ['POST /api/admin/content', () => contentPost(postJson('/api/admin/content', {}))],
    ['GET /api/admin/ebooks', () => ebooksGet(req('/api/admin/ebooks'))],
    ['POST /api/admin/ebooks', () => ebooksPost(req('/api/admin/ebooks', { method: 'POST' }))],
    ['PUT /api/admin/ebooks/[id]', () => ebookPut(req('/api/admin/ebooks/x', { method: 'PUT' }), notFoundParams)],
    ['DELETE /api/admin/ebooks/[id]', () => ebookDelete(req('/api/admin/ebooks/x', { method: 'DELETE' }), notFoundParams)],
    ['GET /api/admin/media', () => mediaGet(req('/api/admin/media'))],
    ['DELETE /api/admin/media', () => mediaDelete(req('/api/admin/media?id=x', { method: 'DELETE' }))],
    ['GET /api/admin/editions', () => editionsGet(req('/api/admin/editions'))],
    ['POST /api/admin/editions', () => editionsPost(postJson('/api/admin/editions', {}))],
    ['DELETE /api/admin/editions', () => editionsDelete(req('/api/admin/editions?id=x', { method: 'DELETE' }))],
    ['GET /api/admin/settings', () => settingsGet(req('/api/admin/settings'))],
    ['PUT /api/admin/settings', () => settingsPut(req('/api/admin/settings', { method: 'PUT' }))],
    ['GET /api/admin/stats', () => statsGet(req('/api/admin/stats'))],
  ];

  it.each(cases)('%s → 401', async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(401);
  });
});

describe('admin login', () => {
  it('rejects a missing or wrong password and issues a token for the right one', async () => {
    expect((await adminAuthPost(postJson('/api/admin/auth', {}))).status).toBe(400);
    expect((await adminAuthPost(postJson('/api/admin/auth', { password: 'wrong-password' }))).status).toBe(401);

    const ok = await adminAuthPost(postJson('/api/admin/auth', { password: ADMIN_PASSWORD }));
    expect(ok.status).toBe(200);
    const body = await ok.json();
    expect(body.success).toBe(true);
    expect(body.token).toMatch(/^noor\./);
  });
});

describe('admin routes with a valid token', () => {
  it('GET /api/admin/stats returns aggregate counters', async () => {
    const res = await statsGet(req('/api/admin/stats', {}, true));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.contentCount).toBe(0);
    expect(body.systemInfo.dbAvailable).toBe(true);
  });

  it('GET/PUT /api/admin/settings read defaults and persist updates', async () => {
    const get = await settingsGet(req('/api/admin/settings', {}, true));
    expect(get.status).toBe(200);
    expect((await get.json()).site_name).toBe('Noor');

    const put = await settingsPut(postJson('/api/admin/settings', { site_name: 'Noor 2' }, true));
    expect(put.status).toBe(200);
    expect((await put.json()).success).toBe(true);
  });

  it('GET/POST /api/admin/content validates the payload shape', async () => {
    expect((await contentGet(req('/api/admin/content', {}, true))).status).toBe(200);
    expect((await contentPost(postJson('/api/admin/content', { value: 'x' }, true))).status).toBe(400);

    const ok = await contentPost(postJson('/api/admin/content', { key: 'hero_title', value: 'Noor' }, true));
    expect(ok.status).toBe(200);
  });

  it('GET/POST /api/admin/ebooks lists and validates uploads', async () => {
    const list = await ebooksGet(req('/api/admin/ebooks', {}, true));
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual([]);

    // Title present but neither file nor content → 400
    const form = new FormData();
    form.set('title', 'Test Book');
    const bad = await ebooksPost(req('/api/admin/ebooks', { method: 'POST', body: form }, true));
    expect(bad.status).toBe(400);

    // No title at all → 400
    const empty = await ebooksPost(req('/api/admin/ebooks', { method: 'POST', body: new FormData() }, true));
    expect(empty.status).toBe(400);
  });

  it('PUT/DELETE /api/admin/ebooks/[id] handle unknown ids', async () => {
    const put = await ebookPut(postJson('/api/admin/ebooks/missing-id', { title: 'x' }, true), notFoundParams);
    expect(put.status).toBe(404);

    const del = await ebookDelete(req('/api/admin/ebooks/missing-id', { method: 'DELETE' }, true), notFoundParams);
    expect(del.status).toBe(200);
    expect((await del.json()).success).toBe(true);
  });

  it('GET/DELETE /api/admin/media validates the id parameter', async () => {
    expect((await mediaGet(req('/api/admin/media', {}, true))).status).toBe(200);
    expect((await mediaDelete(req('/api/admin/media', { method: 'DELETE' }, true))).status).toBe(400);
  });

  it('GET/POST/DELETE /api/admin/editions validates ids and kinds', async () => {
    expect((await editionsGet(req('/api/admin/editions', {}, true))).status).toBe(200);

    expect((await editionsPost(postJson('/api/admin/editions', { id: 'x', kind: 'nope', name: 'N', language: 'en' }, true))).status).toBe(400);
    expect((await editionsPost(postJson('/api/admin/editions', { id: '..bad', kind: 'translation', name: 'N', language: 'en' }, true))).status).toBe(400);

    const ok = await editionsPost(
      postJson('/api/admin/editions', { id: 'xx.test-translation', kind: 'translation', name: 'Test', language: 'en' }, true)
    );
    expect(ok.status).toBe(201);

    expect((await editionsDelete(req('/api/admin/editions?id=not%20valid', { method: 'DELETE' }, true))).status).toBe(400);
    expect((await editionsDelete(req('/api/admin/editions?id=xx.test-translation', { method: 'DELETE' }, true))).status).toBe(200);
  });
});
