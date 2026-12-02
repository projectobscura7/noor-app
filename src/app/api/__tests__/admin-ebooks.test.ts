/**
 * Ebook API route integration tests (backend audit P5).
 *
 * Covers the admin ebook CRUD routes, the public ebook catalog + download
 * tracker, and the setup-export zip endpoint. Handlers are imported and invoked
 * directly with a mocked `@/lib/db`, mocked storage driver, mocked rate limiter
 * and (for the zip error paths) a partially mocked `fs/promises` — no DB, no
 * network, no dev server.
 *
 * Contract asserted here is the CURRENT hardened behaviour:
 *   - 401 without a Bearer token,
 *   - 503 when a persistent DB is required but unavailable,
 *   - 400 on invalid input (zod / manual validation),
 *   - 429 when the rate limiter denies,
 *   - 500 (never a fake 200) when the DB or storage layer fails,
 *   - `no-store` on the authenticated admin list, CDN cache headers on the
 *     public catalog.
 */
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { join } from 'path';
import { Prisma } from '@prisma/client';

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
  curatedEbooksSeeded: () => false,
  ensureEditions: vi.fn(async () => undefined),
  ensureVersePool: vi.fn(async () => undefined),
}));

// Storage is a filesystem/network layer — never touch the real driver.
vi.mock('@/lib/storage', () => ({
  putObject: vi.fn(),
  deleteObject: vi.fn(),
}));

// Rate limiting is switched per test (default: allowed) so the 429 branches are
// reachable without exhausting the real in-memory bucket.
vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return { ...actual, checkRateLimit: vi.fn(async () => true) };
});

// Partial mock: `stat` is controllable per test, everything else is real.
vi.mock('fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('fs/promises')>();
  return { ...actual, stat: vi.fn(actual.stat) };
});

import { db, isDbAvailable } from '@/lib/db';
import { validateAdminPassword } from '@/lib/admin-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { putObject, deleteObject } from '@/lib/storage';
import { stat } from 'fs/promises';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { GET as adminEbooksGet, POST as adminEbooksPost } from '@/app/api/admin/ebooks/route';
import { PUT as adminEbookPut, DELETE as adminEbookDelete } from '@/app/api/admin/ebooks/[id]/route';
import { GET as publicEbooksGet, POST as publicEbooksPost } from '@/app/api/ebooks/route';
import { GET as downloadZipGet } from '@/app/api/download-zip/route';

const ADMIN_PASSWORD = 'test-admin-password';
const token = validateAdminPassword(ADMIN_PASSWORD) as string;

const ebook = db.ebook as unknown as {
  findMany: Mock;
  findUnique: Mock;
  create: Mock;
  update: Mock;
  delete: Mock;
};

const isDbAvailableMock = vi.mocked(isDbAvailable);
const checkRateLimitMock = vi.mocked(checkRateLimit);
const putObjectMock = vi.mocked(putObject);
const deleteObjectMock = vi.mocked(deleteObject);
const statMock = stat as unknown as Mock;

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}, authed = false): NextRequest {
  const headers = new Headers(init?.headers);
  if (authed && token) headers.set('authorization', `Bearer ${token}`);
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function jsonReq(path: string, method: 'POST' | 'PUT', body: unknown, authed = false): NextRequest {
  return req(
    path,
    { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } },
    authed
  );
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

/** A db row for a book that is NOT part of the static catalog. */
const DB_ONLY_ROW = {
  id: 'db-book-1',
  title: 'Custom Upload',
  author: null,
  description: null,
  content: null,
  category: 'Custom',
  language: null,
  pages: null,
  fileName: 'custom.pdf',
  fileUrl: '/books/custom.pdf',
  fileSize: 5,
  coverUrl: null,
  featured: true,
  downloads: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

beforeEach(async () => {
  // Deterministic starting point for every mock (restoreMocks/clearMocks in the
  // vitest config do not restore factory implementations reliably between files).
  vi.resetAllMocks();

  isDbAvailableMock.mockResolvedValue(true);

  ebook.findMany.mockResolvedValue([]);
  ebook.findUnique.mockResolvedValue(null);
  ebook.create.mockImplementation(async (args: { data?: Record<string, unknown> } = {}) => ({
    id: 'created-id',
    ...(args.data ?? {}),
  }));
  ebook.update.mockResolvedValue({ id: 'book-1' });
  ebook.delete.mockResolvedValue({ id: 'book-1' });

  checkRateLimitMock.mockResolvedValue(true);
  putObjectMock.mockResolvedValue({ url: '/books/stored.pdf', driver: 'local', size: 3 });
  deleteObjectMock.mockResolvedValue(true);

  const actualFs = await vi.importActual<typeof import('fs/promises')>('fs/promises');
  statMock.mockImplementation(actualFs.stat);
});

function formRequest(fields: Record<string, string | File>, authed = true): NextRequest {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return req('/api/admin/ebooks', { method: 'POST', body: form }, authed);
}

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/admin/ebooks
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/admin/ebooks', () => {
  it('returns 401 without a Bearer token', async () => {
    const res = await adminEbooksGet(req('/api/admin/ebooks'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
    expect(ebook.findMany).not.toHaveBeenCalled();
  });

  it('returns 200 [] with no-store when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await adminEbooksGet(req('/api/admin/ebooks', {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([]);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(ebook.findMany).not.toHaveBeenCalled();
  });

  it('returns the rows with no-store when the DB is healthy', async () => {
    const rows = [
      { id: 'book-1', title: 'One' },
      { id: 'book-2', title: 'Two' },
    ];
    ebook.findMany.mockResolvedValue(rows);

    const res = await adminEbooksGet(req('/api/admin/ebooks', {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(rows);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(ebook.findMany).toHaveBeenCalledWith({
      orderBy: { createdAt: 'desc' },
      take: 50,
      skip: 0,
    });
  });

  it('returns an honest 500 when findMany rejects', async () => {
    ebook.findMany.mockRejectedValue(new Error('db down'));

    const res = await adminEbooksGet(req('/api/admin/ebooks', {}, true));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to fetch ebooks' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/admin/ebooks
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/admin/ebooks', () => {
  it('returns 401 without a Bearer token', async () => {
    const res = await adminEbooksPost(req('/api/admin/ebooks', { method: 'POST' }));
    expect(res.status).toBe(401);
    expect(putObjectMock).not.toHaveBeenCalled();
    expect(ebook.create).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await adminEbooksPost(formRequest({ title: 'Book', content: '<p>x</p>' }));
    expect(res.status).toBe(503);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it('returns 429 when the rate limiter denies', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await adminEbooksPost(formRequest({ title: 'Book', content: '<p>x</p>' }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Too many requests' });
    expect(ebook.create).not.toHaveBeenCalled();
  });

  it('rejects missing title, overlong title, no file/content, bad extension and oversized files', async () => {
    // No title at all
    expect((await adminEbooksPost(formRequest({}))).status).toBe(400);

    // Title longer than 300 chars
    expect((await adminEbooksPost(formRequest({ title: 'a'.repeat(301) }))).status).toBe(400);

    // Title present but neither a file nor content → 400
    const neither = await adminEbooksPost(formRequest({ title: 'Test Book' }));
    expect(neither.status).toBe(400);
    expect((await neither.json()).error).toBe('Either a file or content is required');

    // Disallowed extension
    const exe = await adminEbooksPost(
      formRequest({
        title: 'Test Book',
        file: new File([new Uint8Array([1])], 'malware.exe', { type: 'application/pdf' }),
      })
    );
    expect(exe.status).toBe(400);

    // File over 200 MB (size faked — never allocate the buffer). Multipart
    // parsing would rebuild the File from the body and drop the faked `size`,
    // so hand the handler the FormData directly.
    const big = new File([new Uint8Array([1])], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: 200 * 1024 * 1024 + 1 });
    const bigForm = new FormData();
    bigForm.set('title', 'Test Book');
    bigForm.set('file', big);
    const bigRequest = req('/api/admin/ebooks', { method: 'POST' }, true);
    vi.spyOn(bigRequest, 'formData').mockResolvedValue(bigForm);
    const tooBig = await adminEbooksPost(bigRequest);
    expect(tooBig.status).toBe(400);
    expect((await tooBig.json()).error).toBe('File size must be under 200MB');

    expect(putObjectMock).not.toHaveBeenCalled();
    expect(ebook.create).not.toHaveBeenCalled();
  });

  it('creates a content-only ebook with sanitized HTML and a content_<ts>.html filename', async () => {
    const res = await adminEbooksPost(
      formRequest({
        title: 'Content Book',
        content: '<p>Hello</p><script>alert(1)</script><style>.x{color:red}</style><p>World</p>',
      })
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.id).toBe('created-id');

    const data = ebook.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.content).toBe('<p>Hello</p><p>World</p>');
    expect(String(data.content)).not.toMatch(/script|style|alert/i);
    expect(String(data.fileName)).toMatch(/^content_\d+\.html$/);
    expect(data.fileUrl).toBe('');
    expect(data.fileSize).toBe(0);
    expect(data.mimeType).toBe('text/html');
    expect(data.category).toBe('General');
    expect(data.language).toBe('English');
    expect(data.featured).toBe(false);
    expect(putObjectMock).not.toHaveBeenCalled();
  });

  it('creates a file upload with the MIME type derived from the extension, never the client type', async () => {
    putObjectMock.mockResolvedValue({ url: '/books/123_book.pdf', driver: 'local', size: 3 });

    const res = await adminEbooksPost(
      formRequest({
        title: 'File Book',
        // the client claims text/html — the route must ignore it
        file: new File([new Uint8Array([1, 2, 3])], 'book.pdf', { type: 'text/html' }),
      })
    );

    expect(res.status).toBe(201);

    expect(putObjectMock).toHaveBeenCalledTimes(1);
    const stored = putObjectMock.mock.calls[0][0] as {
      folder: string;
      filename: string;
      contentType: string;
      body: Buffer;
    };
    expect(stored.folder).toBe('books');
    expect(stored.contentType).toBe('application/pdf');
    expect(stored.filename).toMatch(/^\d+_book\.pdf$/);

    const data = ebook.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.mimeType).toBe('application/pdf');
    expect(data.mimeType).not.toBe('text/html');
    expect(String(data.fileName)).toMatch(/^\d+_book\.pdf$/);
    expect(data.fileUrl).toBe('/books/123_book.pdf');
    expect(data.fileSize).toBe(3);
  });

  it('returns 500 Upload failed when putObject rejects', async () => {
    putObjectMock.mockRejectedValue(new Error('blob unavailable'));

    const res = await adminEbooksPost(
      formRequest({
        title: 'File Book',
        file: new File([new Uint8Array([1])], 'book.epub', { type: 'application/pdf' }),
      })
    );

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Upload failed' });
    expect(ebook.create).not.toHaveBeenCalled();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/admin/ebooks/[id]
// ─────────────────────────────────────────────────────────────────────────────
describe('PUT /api/admin/ebooks/[id]', () => {
  it('returns 401 without a Bearer token', async () => {
    const res = await adminEbookPut(req('/api/admin/ebooks/book-1', { method: 'PUT' }), params('book-1'));
    expect(res.status).toBe(401);
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await adminEbookPut(jsonReq('/api/admin/ebooks/book-1', 'PUT', { title: 'x' }, true), params('book-1'));
    expect(res.status).toBe(503);
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('returns 400 for ids longer than 64 chars', async () => {
    const res = await adminEbookPut(
      jsonReq('/api/admin/ebooks/long', 'PUT', { title: 'x' }, true),
      params('a'.repeat(65))
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid ebook id' });
  });

  it('returns 429 when the rate limiter denies', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await adminEbookPut(jsonReq('/api/admin/ebooks/book-1', 'PUT', { title: 'x' }, true), params('book-1'));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Too many requests' });
  });

  it('rejects invalid pages, non-boolean featured (no string coercion) and empty titles', async () => {
    const cases: unknown[] = [
      { pages: 0 },
      { pages: 10001 },
      { featured: 'false' },
      { title: '   ' },
    ];

    for (const body of cases) {
      const res = await adminEbookPut(jsonReq('/api/admin/ebooks/book-1', 'PUT', body, true), params('book-1'));
      expect(res.status).toBe(400);
      expect((await res.json()).error).toBe('Invalid request');
    }

    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id', async () => {
    ebook.findUnique.mockResolvedValue(null);

    const res = await adminEbookPut(jsonReq('/api/admin/ebooks/missing', 'PUT', { title: 'x' }, true), params('missing'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Ebook not found' });
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('updates successfully, sanitizes content and coerces pages "12" to 12', async () => {
    ebook.findUnique.mockResolvedValue({ id: 'book-1', fileUrl: '', fileName: 'x.pdf' });
    ebook.update.mockResolvedValue({ id: 'book-1', title: 'Updated', pages: 12 });

    const res = await adminEbookPut(
      jsonReq(
        '/api/admin/ebooks/book-1',
        'PUT',
        { title: 'Updated', content: '<p>OK</p><script>alert(1)</script>', pages: '12', featured: false },
        true
      ),
      params('book-1')
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'book-1', title: 'Updated', pages: 12 });

    const call = ebook.update.mock.calls[0][0] as { where: { id: string }; data: Record<string, unknown> };
    expect(call.where).toEqual({ id: 'book-1' });
    expect(call.data.title).toBe('Updated');
    expect(call.data.content).toBe('<p>OK</p>');
    expect(String(call.data.content)).not.toMatch(/script|alert/i);
    expect(call.data.pages).toBe(12);
    expect(call.data.featured).toBe(false);
  });

  it('returns an honest 500 Update failed when the DB update rejects', async () => {
    ebook.findUnique.mockResolvedValue({ id: 'book-1', fileUrl: '', fileName: 'x.pdf' });
    ebook.update.mockRejectedValue(new Error('write failed'));

    const res = await adminEbookPut(jsonReq('/api/admin/ebooks/book-1', 'PUT', { title: 'x' }, true), params('book-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Update failed' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/admin/ebooks/[id]
// ─────────────────────────────────────────────────────────────────────────────
describe('DELETE /api/admin/ebooks/[id]', () => {
  it('returns 401 without a Bearer token', async () => {
    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }), params('book-1'));
    expect(res.status).toBe(401);
    expect(deleteObjectMock).not.toHaveBeenCalled();
    expect(ebook.delete).not.toHaveBeenCalled();
  });

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }, true), params('book-1'));
    expect(res.status).toBe(503);
    expect(ebook.delete).not.toHaveBeenCalled();
  });

  it('returns 400 for ids longer than 64 chars', async () => {
    const res = await adminEbookDelete(
      req('/api/admin/ebooks/long', { method: 'DELETE' }, true),
      params('a'.repeat(65))
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid ebook id' });
  });

  it('returns 429 when the rate limiter denies', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }, true), params('book-1'));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Too many requests' });
  });

  it('returns 200 without touching storage for an unknown id', async () => {
    ebook.findUnique.mockResolvedValue(null);

    const res = await adminEbookDelete(req('/api/admin/ebooks/missing', { method: 'DELETE' }, true), params('missing'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(deleteObjectMock).not.toHaveBeenCalled();
    expect(ebook.delete).not.toHaveBeenCalled();
  });

  it('deletes the stored object and the row for a known id', async () => {
    ebook.findUnique.mockResolvedValue({ id: 'book-1', fileUrl: '/books/1_book.pdf' });

    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }, true), params('book-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(deleteObjectMock).toHaveBeenCalledWith('/books/1_book.pdf');
    expect(ebook.delete).toHaveBeenCalledWith({ where: { id: 'book-1' } });
  });

  it('still returns 200 when deleteObject reports the object missing', async () => {
    ebook.findUnique.mockResolvedValue({ id: 'book-1', fileUrl: '/books/gone.pdf' });
    deleteObjectMock.mockResolvedValue(false);

    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }, true), params('book-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(ebook.delete).toHaveBeenCalledWith({ where: { id: 'book-1' } });
  });

  it('returns an honest 500 when the DB lookup/delete rejects', async () => {
    ebook.findUnique.mockRejectedValue(new Error('db down'));

    const res = await adminEbookDelete(req('/api/admin/ebooks/book-1', { method: 'DELETE' }, true), params('book-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Delete failed' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/ebooks (public catalog)
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/ebooks', () => {
  it('returns the catalog with categories, source and CDN cache headers', async () => {
    const res = await publicEbooksGet(req('/api/ebooks'));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(Array.isArray(body.ebooks)).toBe(true);
    expect(body.ebooks.length).toBe(STATIC_EBOOKS.length);
    expect(body.ebooks.length).toBeGreaterThan(0);
    expect(Array.isArray(body.categories)).toBe(true);
    expect(body.categories.length).toBeGreaterThan(0);
    expect(body.source).toBe('static');
    expect(res.headers.get('cache-control')).toContain('s-maxage=300');
  });

  it('merges DB-only rows and normalizes featured/downloads', async () => {
    ebook.findMany.mockResolvedValue([DB_ONLY_ROW]);

    const res = await publicEbooksGet(req('/api/ebooks'));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.source).toBe('merged');
    expect(body.ebooks.length).toBe(STATIC_EBOOKS.length + 1);

    const custom = body.ebooks.find((e: { id: string }) => e.id === 'db-book-1');
    expect(custom).toEqual({
      id: 'db-book-1',
      title: 'Custom Upload',
      author: '',
      description: '',
      content: '',
      coverUrl: '',
      fileUrl: '/books/custom.pdf',
      fileName: 'custom.pdf',
      fileSize: 5,
      category: 'Custom',
      pages: 0,
      language: 'English',
      isFeatured: true,
      downloads: 0,
    });
  });

  it('applies category, search and featured filters', async () => {
    ebook.findMany.mockResolvedValue([DB_ONLY_ROW]);

    const byCategory = await (await publicEbooksGet(req('/api/ebooks?category=Custom'))).json();
    expect(byCategory.ebooks.map((e: { id: string }) => e.id)).toEqual(['db-book-1']);

    const bySearch = await (await publicEbooksGet(req('/api/ebooks?search=custom%20upload'))).json();
    expect(bySearch.ebooks.map((e: { id: string }) => e.id)).toEqual(['db-book-1']);

    const featured = await (await publicEbooksGet(req('/api/ebooks?featured=true'))).json();
    expect(featured.ebooks.length).toBeGreaterThan(0);
    expect(featured.ebooks.every((e: { isFeatured: boolean }) => e.isFeatured)).toBe(true);
    expect(featured.ebooks.some((e: { id: string }) => e.id === 'db-book-1')).toBe(true);

    // categories are computed over the unfiltered catalog
    expect(featured.categories).toContainEqual({ name: 'Custom', count: 1 });
  });

  it('falls back to the static catalog when the DB is unavailable or findMany throws', async () => {
    isDbAvailableMock.mockResolvedValue(false);
    const unavailable = await publicEbooksGet(req('/api/ebooks'));
    expect(unavailable.status).toBe(200);
    const unavailableBody = await unavailable.json();
    expect(unavailableBody.source).toBe('static');
    expect(unavailableBody.ebooks.length).toBe(STATIC_EBOOKS.length);
    expect(unavailable.headers.get('cache-control')).toContain('s-maxage=300');

    vi.resetAllMocks();
    isDbAvailableMock.mockResolvedValue(true);
    ebook.findMany.mockRejectedValue(new Error('db exploded'));

    const failed = await publicEbooksGet(req('/api/ebooks'));
    expect(failed.status).toBe(200);
    const failedBody = await failed.json();
    expect(failedBody.source).toBe('static');
    expect(failedBody.ebooks.length).toBe(STATIC_EBOOKS.length);
    expect(failed.headers.get('cache-control')).toContain('s-maxage=300');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/ebooks (download tracking)
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/ebooks', () => {
  it('validates the id: required, strict schema, max 64 chars', async () => {
    expect((await publicEbooksPost(jsonReq('/api/ebooks', 'POST', {}))).status).toBe(400);
    expect((await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'x', extra: true }))).status).toBe(400);
    expect((await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'a'.repeat(65) }))).status).toBe(400);
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('returns 429 when the rate limiter denies', async () => {
    checkRateLimitMock.mockResolvedValueOnce(false);

    const res = await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'some-book' }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'Too many requests' });
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('returns 200 tracked:false when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'some-book' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, tracked: false });
    expect(ebook.update).not.toHaveBeenCalled();
  });

  it('increments the download counter on success', async () => {
    const res = await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'some-book' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(ebook.update).toHaveBeenCalledWith({
      where: { id: 'some-book' },
      data: { downloads: { increment: 1 } },
    });
  });

  it('maps Prisma P2025 to 404 Ebook not found', async () => {
    ebook.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Record not found', { code: 'P2025', clientVersion: '6.19.3' })
    );

    const res = await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'missing' }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Ebook not found' });
  });

  it('returns 500 Failed to track download on a generic DB error', async () => {
    ebook.update.mockRejectedValue(new Error('connection reset'));

    const res = await publicEbooksPost(jsonReq('/api/ebooks', 'POST', { id: 'some-book' }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to track download' });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/download-zip
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/download-zip', () => {
  const zipPath = join(process.cwd(), 'public', 'noor-app.zip');

  async function zipSize(): Promise<number> {
    const s = await statMock(zipPath);
    return s.size as number;
  }

  it('streams the archive as an attachment with range support', async () => {
    const total = await zipSize();

    const res = await downloadZipGet(req('/api/download-zip'));
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/zip');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(res.headers.get('content-disposition')).toContain('attachment');
    expect(res.headers.get('content-disposition')).toContain('noor-app.zip');
    expect(res.headers.get('content-length')).toBe(String(total));
    expect(res.headers.get('content-range')).toBeNull();

    // Never buffer the 28 MB archive — abort the stream immediately.
    await res.body?.cancel();
  });

  it('serves byte ranges: 0-9, suffix -5 and open-ended 10-', async () => {
    const total = await zipSize();

    const first = await downloadZipGet(req('/api/download-zip', { headers: { range: 'bytes=0-9' } }));
    expect(first.status).toBe(206);
    expect(first.headers.get('content-range')).toBe(`bytes 0-9/${total}`);
    expect(first.headers.get('content-length')).toBe('10');
    await first.body?.cancel();

    const suffix = await downloadZipGet(req('/api/download-zip', { headers: { range: 'bytes=-5' } }));
    expect(suffix.status).toBe(206);
    expect(suffix.headers.get('content-range')).toBe(`bytes ${total - 5}-${total - 1}/${total}`);
    expect(suffix.headers.get('content-length')).toBe('5');
    await suffix.body?.cancel();

    const tail = await downloadZipGet(req('/api/download-zip', { headers: { range: 'bytes=10-' } }));
    expect(tail.status).toBe(206);
    expect(tail.headers.get('content-range')).toBe(`bytes 10-${total - 1}/${total}`);
    expect(tail.headers.get('content-length')).toBe(String(total - 10));
    await tail.body?.cancel();
  });

  it('returns 416 with Content-Range bytes */<size> for malformed or out-of-range ranges', async () => {
    const total = await zipSize();

    for (const range of ['bytes=abc', 'bytes=-', `bytes=${total}-`]) {
      const res = await downloadZipGet(req('/api/download-zip', { headers: { range } }));
      expect(res.status).toBe(416);
      expect(res.headers.get('content-range')).toBe(`bytes */${total}`);
      expect(res.body).toBeNull();
    }
  });

  it('returns 404 Archive not available when stat rejects with ENOENT', async () => {
    statMock.mockRejectedValueOnce(Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }));

    const res = await downloadZipGet(req('/api/download-zip'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Archive not available' });
  });

  it('returns 503 Archive is empty when the file size is 0', async () => {
    statMock.mockResolvedValueOnce({ size: 0 });

    const res = await downloadZipGet(req('/api/download-zip'));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Archive is empty' });
  });

  it('returns 500 Failed to read archive on EACCES', async () => {
    statMock.mockRejectedValueOnce(Object.assign(new Error('EACCES: permission denied'), { code: 'EACCES' }));

    const res = await downloadZipGet(req('/api/download-zip'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to read archive' });
  });
});
