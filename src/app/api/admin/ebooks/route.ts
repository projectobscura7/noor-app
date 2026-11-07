import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { putObject } from '@/lib/storage';
import { createLogger } from '@/lib/logger';
import { sanitizeRichHtml } from '@/lib/sanitize-html';

const log = createLogger('admin/ebooks');

// D6: uploads up to 200 MB need a generous function budget
export const maxDuration = 60;

/** Folder used by the storage driver for ebook binaries. */
const STORAGE_FOLDER = 'books';

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    // D3: no filesystem mirror any more — without a DB there is no catalog
    return NextResponse.json([]);
  }

  try {
    const ebooks = await db.ebook.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(ebooks);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(
      { error: 'Ebook uploads require a persistent database (not available on Vercel serverless)' },
      { status: 503 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const title = formData.get('title') as string;
    const author = (formData.get('author') as string) || null;
    const description = (formData.get('description') as string) || null;
    // F003: sanitize rich HTML before it is stored — it is rendered with
    // dangerouslySetInnerHTML in the public reader.
    const content = sanitizeRichHtml(formData.get('content') as string);
    const category = (formData.get('category') as string) || 'General';
    const language = (formData.get('language') as string) || 'English';
    const pages = formData.get('pages') ? parseInt(formData.get('pages') as string, 10) : null;
    const featured = formData.get('featured') === 'true';

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    // File is optional if content is provided
    let fileName = '';
    let fileUrl = '';
    let fileSize = 0;
    let mimeType = 'text/html';

    if (file) {
      // Max 200MB
      if (file.size > 200 * 1024 * 1024) {
        return NextResponse.json({ error: 'File size must be under 200MB' }, { status: 400 });
      }

      const allowedExtensions = ['.pdf', '.epub', '.txt', '.doc', '.docx'];
      const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();

      if (!allowedExtensions.includes(ext)) {
        return NextResponse.json(
          { error: 'Invalid file type. Allowed: PDF, EPUB, TXT, DOC, DOCX' },
          { status: 400 }
        );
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
      return NextResponse.json(
        { error: 'Either a file or content is required' },
        { status: 400 }
      );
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
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}