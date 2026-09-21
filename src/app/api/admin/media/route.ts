import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { writeFile, mkdir, unlink } from 'fs/promises';
import { join, resolve, basename, sep } from 'path';
import { checkAdminAuth } from '@/lib/admin-auth';

/**
 * SECURITY (Phase A2/A3, docs/BACKEND-AUDIT.md findings #2, #3):
 * - `folder` is sanitized against an allowlist — prevents path traversal
 *   writes outside `public/`.
 * - File uploads are restricted by extension + MIME type + size.
 * - Delete resolves the stored path and asserts containment inside `public/`
 *   before unlinking.
 */

const PUBLIC_ROOT = resolve(process.cwd(), 'public');

const ALLOWED_FOLDERS = new Set(['uploads', 'media', 'images', 'covers', 'books']);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf', '.epub']);
const ALLOWED_MIME_PREFIXES = ['image/', 'application/pdf', 'application/epub'];
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

/** Ensure a user-supplied path stays inside `public/`. Throws otherwise. */
function assertInsidePublic(relPath: string): string {
  const full = resolve(PUBLIC_ROOT, relPath);
  if (full !== PUBLIC_ROOT && !full.startsWith(PUBLIC_ROOT + sep)) {
    throw new Error('Path traversal detected');
  }
  return full;
}

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }

  try {
    const media = await db.mediaFile.findMany({
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(media);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'File uploads require a persistent database' }, { status: 503 });
  }

  try {

    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const alt = formData.get('alt') as string | null;
    const rawFolder = (formData.get('folder') as string) || 'uploads';

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // ── A2: sanitize folder against traversal + allowlist ──
    const folder = basename(rawFolder.replace(/\\/g, '/'));
    if (!ALLOWED_FOLDERS.has(folder)) {
      return NextResponse.json(
        { error: `Invalid folder. Allowed: ${[...ALLOWED_FOLDERS].join(', ')}` },
        { status: 400 }
      );
    }

    // ── A2: size limit ──
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'File size must be under 20MB' }, { status: 400 });
    }

    // ── A2: extension + MIME allowlist ──
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return NextResponse.json(
        { error: 'Invalid file type. Allowed: JPG, PNG, WEBP, GIF, PDF, EPUB' },
        { status: 400 }
      );
    }
    const mime = file.type || 'application/octet-stream';
    if (!ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
      return NextResponse.json({ error: 'Invalid MIME type' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filename = `${timestamp}_${safeName}`;

    // Assert the destination stays inside public/ (defense in depth)
    const uploadDir = assertInsidePublic(folder);
    await mkdir(uploadDir, { recursive: true });

    const filePath = assertInsidePublic(join(folder, filename));
    await writeFile(filePath, buffer);

    const publicUrl = `/${folder}/${filename}`;

    const mediaFile = await db.mediaFile.create({
      data: {
        filename,
        url: publicUrl,
        mimeType: mime,
        size: file.size,
        alt,
        folder,
      },
    });

    return NextResponse.json(mediaFile, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'Path traversal detected') {
      return NextResponse.json({ error: 'Invalid path' }, { status: 400 });
    }
    console.error('Media upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: false, error: 'Requires persistent database' }, { status: 503 });
  }

  try {

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    const mediaFile = await db.mediaFile.findUnique({ where: { id } });

    if (mediaFile) {
      // ── A3: resolve stored path and assert containment before unlink ──
      try {
        const rel = mediaFile.url.replace(/^\/+/, '');
        const filePath = assertInsidePublic(rel);
        await unlink(filePath);
      } catch (err) {
        if (err instanceof Error && err.message === 'Path traversal detected') {
          console.warn('Media delete blocked: stored path escapes public/. Deleting DB row only.');
        }
        // File may not exist — continue with DB deletion
      }

      await db.mediaFile.delete({ where: { id } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Media delete error:', error);
    return NextResponse.json({ success: false, error: 'Delete failed' }, { status: 500 });
  }
}