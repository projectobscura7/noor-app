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
  count: Mock;
  groupBy: Mock;
  aggregate: Mock;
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
  ebook.count.mockResolvedValue(0);
  ebook.groupBy.mockResolvedValue([]);
  ebook.aggregate.mockResolvedValue({ _sum: { fileSize: 0 } });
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

  it('returns 503 when the DB is unavailable', async () => {
    isDbAvailableMock.mockResolvedValue(false);

    const res = await adminEbooksGet(req('/api/admin/ebooks', {}, true));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: 'Database not available' });
    expect(ebook.findMany).not.toHaveBeenCalled();
  });

  it('returns the page, facets and catalog-wide stats with no-store', async () => {
    const rows = [
      { id: 'book-1', title: 'One', category: 'Hadith', featured: true },
      { id: 'book-2', title: 'Two', category: 'Hadith', featured: false },
    ];
    ebook.findMany.mockResolvedValue(rows);
    ebook.count.mockImplementation(
      async (args?: { where?: { featured?: boolean } }) =>
        args?.where?.featured ? 1 : 2
    );
    ebook.groupBy.mockResolvedValue([
      { language: 'English', _count: { _all: 2 } },
    ]);
    ebook.aggregate.mockResolvedValue({ _sum: { fileSize: 1234 } });

    const res = await adminEbooksGet(req('/api/admin/ebooks', {}, true));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ebooks: rows,
      categories: ['Hadith'],
      languages: [
        {
          code: 'en',
          name: 'English',
          nativeName: 'English',
          flag: '🇬🇧',
          count: 2,
        },
      ],
      total: 2,
      limit: 25,
      offset: 0,
      hasMore: false,
      stats: {
        totalBooks: 2,
        totalSize: 1234,
        featuredCount: 1,
        categoryCount: 1,
      },
    });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(ebook.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { createdAt: 'desc' },
        take: 25,
        skip: 0,
      })
    );
    expect(ebook.findMany).toHaveBeenCalledWith({
      distinct: ['category'],
      select: { category: true },
      orderBy: { category: 'asc' },
      take: 200,
    });
  });

  it('applies search, category, language and pagination', async () => {
    ebook.findMany.mockResolvedValue([]);
    ebook.count.mockResolvedValue(30);

    const res = await adminEbooksGet(
      req(
        '/api/admin/ebooks?search=dua&category=Hadith&language=en&limit=10&offset=10',
        {},
        true
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.limit).toBe(10);
    expect(body.offset).toBe(10);
    expect(body.hasMore).toBe(true);

    const findManyCalls = ebook.findMany.mock.calls as Array<
      [{ skip?: number; take?: number; where?: unknown }]
    >;
    const pageQuery = findManyCalls
      .map(([args]) => args)
      .find((args) => args?.skip === 10);
    expect(pageQuery?.take).toBe(10);
    const where = JSON.stringify(pageQuery?.where);
    expect(where).toContain('dua');
    expect(where).toContain('Hadith');
    expect(where).toContain('English');

    expect(
      (
        await adminEbooksGet(
          req('/api/admin/ebooks?language=xx', {}, true)
        )
      ).status
    ).toBe(400);
    expect(
      (
        await adminEbooksGet(
          req(`/api/admin/ebooks?search=${'a'.repeat(101)}`, {}, true)
        )
      ).status
    ).toBe(400);
  });

  it('returns an honest 500 when a query rejects', async () => {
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
    expect(data.language).toBe('en');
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

  it('stores a valid cover URL and rejects unsafe cover URLs', async () => {
    const ok = await adminEbooksPost(
      formRequest({
        title: 'Cover Book',
        content: '<p>x</p>',
        coverUrl: 'https://example.com/cover.jpg',
      })
    );
    expect(ok.status).toBe(201);
    const data = ebook.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.coverUrl).toBe('https://example.com/cover.jpg');

    for (const coverUrl of [
      'javascript:alert(1)',
      '//evil.example/x',
      '/\\evil',
      'data:image/png;base64,x',
    ]) {
      const bad = await adminEbooksPost(
        formRequest({ title: 'Cover Book', content: '<p>x</p>', coverUrl })
      );
      expect(bad.status).toBe(400);
    }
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

  it('updates and clears the cover URL, rejecting unsafe values', async () => {
    ebook.findUnique.mockResolvedValue({ id: 'book-1' });

    const ok = await adminEbookPut(
      jsonReq(
        '/api/admin/ebooks/book-1',
        'PUT',
        { coverUrl: 'https://example.com/c.jpg' },
        true
      ),
      params('book-1')
    );
    expect(ok.status).toBe(200);
    expect(ebook.update).toHaveBeenCalledWith({
      where: { id: 'book-1' },
      data: { coverUrl: 'https://example.com/c.jpg' },
    });

    ebook.update.mockClear();
    const cleared = await adminEbookPut(
      jsonReq('/api/admin/ebooks/book-1', 'PUT', { coverUrl: null }, true),
      params('book-1')
    );
    expect(cleared.status).toBe(200);
    expect(ebook.update).toHaveBeenCalledWith({
      where: { id: 'book-1' },
      data: { coverUrl: null },
    });

    const bad = await adminEbookPut(
      jsonReq(
        '/api/admin/ebooks/book-1',
        'PUT',
        { coverUrl: 'javascript:alert(1)' },
        true
      ),
      params('book-1')
    );
    expect(bad.status).toBe(400);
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
  function mockCatalog() {
    ebook.count.mockResolvedValue(1);
    ebook.findMany.mockResolvedValue([DB_ONLY_ROW]);
    ebook.groupBy.mockImplementation(async (args: { by?: string[] } = {}) =>
      args.by?.[0] === 'category'
        ? [{ category: DB_ONLY_ROW.category, _count: { _all: 1 } }]
        : [{ language: 'English', _count: { _all: 1 } }]
    );
  }

  it('returns DB rows, facets and short CDN cache headers', async () => {
    mockCatalog();
    const res = await publicEbooksGet(req('/api/ebooks'));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.limit).toBe(24);
    expect(body.offset).toBe(0);
    expect(body.hasMore).toBe(false);
    expect(body.ebooks).toHaveLength(1);
    expect(body.ebooks[0]).toMatchObject({
      id: 'db-book-1',
      title: 'Custom Upload',
      author: '',
      description: '',
      content: '',
      category: 'Custom',
      language: 'en',
      languageCode: 'en',
      isFeatured: true,
      downloads: 0,
      hasContent: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    expect(body.categories).toEqual([{ name: 'Custom', count: 1 }]);
    expect(body.languages).toContainEqual(
      expect.objectContaining({ code: 'en', count: 1 })
    );
    expect(body.featured).toHaveLength(1);
    expect(body.source).toBeUndefined();
    expect(res.headers.get('cache-control')).toContain('s-maxage=60');
  });

  it('returns an empty database as an empty catalog, not static content', async () => {
    const res = await publicEbooksGet(req('/api/ebooks'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({
      ebooks: [],
      categories: [],
      languages: [],
      featured: [],
      total: 0,
      hasMore: false,
    });
  });

  it('validates params and applies search, category, language, sort and pagination', async () => {
    mockCatalog();
    const res = await publicEbooksGet(
      req(
        '/api/ebooks?search=custom&category=Custom&language=English&sort=title&limit=5&offset=5&featured=true'
      )
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.limit).toBe(5);
    expect(body.offset).toBe(5);

    const findManyCalls = ebook.findMany.mock.calls as Array<
      [{ skip?: number; take?: number; orderBy?: unknown; where?: unknown }]
    >;
    const paginated = findManyCalls
      .map(([args]) => args)
      .find((args) => args?.skip === 5);
    expect(paginated?.take).toBe(5);
    expect(paginated?.orderBy).toEqual([{ title: 'asc' }, { id: 'asc' }]);
    const where = JSON.stringify(paginated?.where);
    expect(where).toContain('custom');
    expect(where).toContain('Custom');
    expect(where).toContain('English');
    expect(where).toContain('featured');

    // Category facets ignore the category filter but keep search/language;
    // language facets do the opposite.
    const groupByCalls = ebook.groupBy.mock.calls as Array<
      [{ by?: string[]; where?: unknown }]
    >;
    const categoryGroup = groupByCalls.find(
      ([args]) => args?.by?.[0] === 'category'
    )?.[0];
    const categoryWhere = JSON.stringify(categoryGroup?.where);
    expect(categoryWhere).not.toContain('Custom');
    expect(categoryWhere).toContain('English');

    const languageGroup = groupByCalls.find(
      ([args]) => args?.by?.[0] === 'language'
    )?.[0];
    const languageWhere = JSON.stringify(languageGroup?.where);
    expect(languageWhere).toContain('Custom');
    expect(languageWhere).not.toContain('English');

    expect((await publicEbooksGet(req('/api/ebooks?sort=bogus'))).status).toBe(400);
    expect((await publicEbooksGet(req('/api/ebooks?language=xx'))).status).toBe(400);
    expect(
      (await publicEbooksGet(req(`/api/ebooks?search=${'a'.repeat(101)}`))).status
    ).toBe(400);
  });

  it('clamps the page size and computes hasMore from the filtered total', async () => {
    ebook.count.mockResolvedValue(30);
    ebook.findMany.mockImplementation(async (args: { skip?: number } = {}) =>
      args.skip === 24 ? [DB_ONLY_ROW] : []
    );
    ebook.groupBy.mockResolvedValue([]);

    const body = await (
      await publicEbooksGet(req('/api/ebooks?offset=24&limit=999'))
    ).json();
    expect(body.limit).toBe(60);
    expect(body.hasMore).toBe(true);
  });

  it('fetches the featured rail separately from pagination', async () => {
    mockCatalog();
    await publicEbooksGet(req('/api/ebooks?offset=24&limit=5'));

    const featuredCall = (
      ebook.findMany.mock.calls as Array<
        [{ where?: { featured?: boolean }; skip?: number }]
      >
    ).find(
      ([args]) => args?.where?.featured === true && args?.skip === undefined
    );
    expect(featuredCall?.[0]).toMatchObject({
      where: { featured: true },
      take: 20,
    });
  });

  it('returns 503 instead of static content when the DB is unavailable or fails', async () => {
    isDbAvailableMock.mockResolvedValue(false);
    const unavailable = await publicEbooksGet(req('/api/ebooks'));
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ error: 'Database not available' });

    isDbAvailableMock.mockResolvedValue(true);
    ebook.count.mockRejectedValue(new Error('db exploded'));
    const failed = await publicEbooksGet(req('/api/ebooks'));
    expect(failed.status).toBe(503);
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
