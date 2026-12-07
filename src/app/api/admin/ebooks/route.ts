import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { requireAdmin } from '@/lib/api-helpers';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { putObject } from '@/lib/storage';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { sanitizeRichHtml } from '@/lib/sanitize-html';
import { parsePagination } from '@/lib/pagination';
import { mergeCategoryFacets } from '@/lib/ebook-catalog';

const log = createLogger('admin/ebooks');

// D6: uploads up to 200 MB need a generous function budget
export const maxDuration = 60;

/** Folder used by the storage driver for ebook binaries. */
const STORAGE_FOLDER = 'books';

/** P2: bound every text field that lands in the DB. */
const MAX_TITLE = 300;
const MAX_AUTHOR = 200;
const MAX_DESCRIPTION = 5_000;
const MAX_CONTENT = 2 * 1024 * 1024; // 2 MB of rich HTML
const MAX_CATEGORY = 100;
const MAX_LANGUAGE = 50;

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    // D3: no filesystem mirror any more — without a DB there is no catalog
    return NextResponse.json({ ebooks: [], categories: [] }, { headers: NO_STORE });
  }

  try {
    const { limit, offset } = parsePagination(new URL(request.url).searchParams);
    const [ebooks, categoryRows] = await Promise.all([
      db.ebook.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      db.ebook.findMany({
        distinct: ['category'],
        select: { category: true },
        orderBy: { category: 'asc' },
        take: 200,
      }),
    ]);
    const categories = mergeCategoryFacets(
      categoryRows.map((row) => ({
        category: row.category,
        _count: { _all: 1 },
      }))
    ).map((facet) => facet.name);
    return NextResponse.json({ ebooks, categories }, { headers: NO_STORE });
  } catch (error) {
    log.error('ebook list failed', { error });
    return apiError('Failed to fetch ebooks', 500);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return apiError('Ebook uploads require a persistent database (not available on Vercel serverless)', 503);
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:ebooks:post:${ip}`, { limit: 20, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const title = ((formData.get('title') as string) || '').trim();
    const author = ((formData.get('author') as string) || '').trim().slice(0, MAX_AUTHOR) || null;
    const descriptionRaw = (formData.get('description') as string) || '';
    const description = descriptionRaw.slice(0, MAX_DESCRIPTION) || null;
    // F003: sanitize rich HTML before it is stored — it is rendered with
    // dangerouslySetInnerHTML in the public reader. Bound the raw input first
    // so the sanitizer never has to walk an unbounded string.
    const contentRaw = ((formData.get('content') as string) || '').slice(0, MAX_CONTENT);
    const content = contentRaw ? sanitizeRichHtml(contentRaw) : '';
    const category = (((formData.get('category') as string) || 'General').trim() || 'General').slice(0, MAX_CATEGORY);
    const language = (((formData.get('language') as string) || 'en').trim() || 'en').slice(0, MAX_LANGUAGE);
    const pagesRaw = parseInt((formData.get('pages') as string) || '', 10);
    const pages = Number.isFinite(pagesRaw) && pagesRaw > 0 && pagesRaw <= 100_000 ? pagesRaw : null;
    const featured = formData.get('featured') === 'true';

    if (!title || title.length > MAX_TITLE) {
      return apiError(`Title is required (max ${MAX_TITLE} chars)`, 400);
    }

    // File is optional if content is provided
    let fileName = '';
    let fileUrl = '';
    let fileSize = 0;
    let mimeType = 'text/html';

    if (file) {
      // Max 200MB
      if (file.size > 200 * 1024 * 1024) {
        return apiError('File size must be under 200MB', 400);
      }

      const allowedExtensions = ['.pdf', '.epub', '.txt', '.doc', '.docx'];
      const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

      if (!allowedExtensions.includes(ext)) {
        return apiError('Invalid file type. Allowed: PDF, EPUB, TXT, DOC, DOCX', 400);
      }

      // MIME type derived from the extension allowlist — never trust the
      // client-supplied file.type (M6/F012): it is stored and served back as
      // the response Content-Type, so a forged value enables same-origin XSS.
      const MIME_BY_EXT: Record<string, string> = {
        '.pdf': 'application/pdf',
        '.epub': 'application/epub+zip',
        '.txt': 'text/plain',
        '.doc': 'application/msword',
        '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      };
      mimeType = MIME_BY_EXT[ext];

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      fileName = `${timestamp}_${safeName}`;

      // ── D3: local driver writes to public/books, blob driver to object storage ──
      const stored = await putObject({
        folder: STORAGE_FOLDER,
        filename: fileName,
        body: buffer,
        contentType: mimeType,
      });

      fileUrl = stored.url;
      fileSize = file.size;
    } else if (!content) {
      return apiError('Either a file or content is required', 400);
    }

    const ebook = await db.ebook.create({
      data: {
        title,
        author,
        description,
        content,
        category,
        language,
        pages,
        fileName: fileName || `content_${Date.now()}.html`,
        fileUrl,
        fileSize,
        mimeType,
        featured,
      },
    });

    log.info('ebook created', { id: ebook.id, driver: file ? 'storage' : 'content' });
    return NextResponse.json(ebook, { status: 201 });
  } catch (error) {
    log.error('ebook upload failed', { error });
    return apiError('Upload failed', 500);
  }
}