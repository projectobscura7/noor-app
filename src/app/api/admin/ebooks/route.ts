import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { writeFile, mkdir, readFile } from 'fs/promises';
import { join } from 'path';
import { checkAdminAuth } from '@/lib/admin-auth';

const BOOKS_DIR = 'books';

async function updateManifest() {
  try {
    if (!(await isDbAvailable())) return;
    const ebooks = await db.ebook.findMany({ orderBy: { createdAt: 'desc' } });
    const manifestDir = join(process.cwd(), 'public', BOOKS_DIR);
    await mkdir(manifestDir, { recursive: true });
    await writeFile(
      join(manifestDir, 'manifest.json'),
      JSON.stringify(ebooks, null, 2)
    );
  } catch {
    // Non-critical — manifest is a convenience for Vercel deployments
  }
}

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    // Try manifest.json fallback
    try {
      const manifestPath = join(process.cwd(), 'public', BOOKS_DIR, 'manifest.json');
      const data = await readFile(manifestPath, 'utf-8');
      const parsed = JSON.parse(data);
      if (Array.isArray(parsed)) return NextResponse.json(parsed);
    } catch {
      // No manifest either
    }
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
    const content = (formData.get('content') as string) || null;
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

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      fileName = `${timestamp}_${safeName}`;

      const uploadDir = join(process.cwd(), 'public', BOOKS_DIR);
      await mkdir(uploadDir, { recursive: true });

      const filePath = join(uploadDir, fileName);
      await writeFile(filePath, buffer);

      fileUrl = `/${BOOKS_DIR}/${fileName}`;
      fileSize = file.size;
      mimeType = file.type || 'application/octet-stream';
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

    // Update manifest for Vercel deployment
    await updateManifest();

    return NextResponse.json(ebook, { status: 201 });
  } catch (error) {
    console.error('Ebook upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}