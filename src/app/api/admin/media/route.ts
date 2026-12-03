import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { requireAdmin } from '@/lib/api-helpers';
import { db, isDbAvailable } from '@/lib/db';
import { basename } from 'path';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { putObject, deleteObject } from '@/lib/storage';
import { parsePagination } from '@/lib/pagination';

const log = createLogger('admin/media');

// D6: uploads up to 20 MB + blob transfer need a generous function budget
export const maxDuration = 60;

/**
 * SECURITY (Phase A2/A3, docs/BACKEND-AUDIT.md findings #2, #3):
 * - `folder` is sanitized against an allowlist — prevents path traversal
 *   writes outside the storage root.
 * - File uploads are restricted by extension + MIME type + size.
 * - Delete resolves the stored path and asserts containment before removal.
 *
 * Phase D3: filesystem access is delegated to lib/storage.ts, which selects
 * between the local `public/` driver and Vercel Blob (S3-compatible) at runtime
 * — so uploads keep working on read-only serverless filesystems.
 */

const ALLOWED_FOLDERS = new Set(['uploads', 'media', 'images', 'covers', 'books']);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf', '.epub']);
const ALLOWED_MIME_PREFIXES = ['image/', 'application/pdf', 'application/epub'];
const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20 MB

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }

  try {
    const { limit, offset } = parsePagination(new URL(request.url).searchParams);
    const media = await db.mediaFile.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset,
    });
    return NextResponse.json(media, { headers: NO_STORE });
  } catch (error) {
    log.error('media list failed', { error });
    return apiError('Failed to fetch media', 500);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return apiError('File uploads require a persistent database', 503);
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:media:upload:${ip}`, { limit: 20, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const rawAlt = formData.get('alt');
    const alt = typeof rawAlt === 'string' ? rawAlt.trim().slice(0, 300) : null;
    const rawFolder = (formData.get('folder') as string) || 'uploads';

    if (!file) {
      return apiError('No file provided', 400);
    }

    // ── A2: sanitize folder against traversal + allowlist ──
    const folder = basename(rawFolder.replace(/\\/g, '/'));
    if (!ALLOWED_FOLDERS.has(folder)) {
      return apiError(`Invalid folder. Allowed: ${[...ALLOWED_FOLDERS].join(', ')}`, 400);
    }

    // ── A2: size limit ──
    if (file.size > MAX_FILE_SIZE) {
      return apiError('File size must be under 20MB', 400);
    }

    // ── A2: extension + MIME allowlist ──
    const ext = file.name.substring(file.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return apiError('Invalid file type. Allowed: JPG, PNG, WEBP, GIF, PDF, EPUB', 400);
    }
    const mime = file.type || 'application/octet-stream';
    if (!ALLOWED_MIME_PREFIXES.some((p) => mime.startsWith(p))) {
      return apiError('Invalid MIME type', 400);
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const timestamp = Date.now();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const filename = `${timestamp}_${safeName}`;

    // ── D3: storage driver handles path containment + cloud upload ──
    const stored = await putObject({ folder, filename, body: buffer, contentType: mime });

    const mediaFile = await db.mediaFile.create({
      data: {
        filename,
        url: stored.url,
        mimeType: mime,
        size: file.size,
        alt,
        folder,
      },
    });

    log.info('media uploaded', { folder, bytes: file.size, driver: stored.driver });
    return NextResponse.json(mediaFile, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === 'Path traversal detected') {
      return apiError('Invalid path', 400);
    }
    log.error('media upload failed', { error });
    return apiError('Upload failed', 500);
  }
}

export async function DELETE(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return apiError('Requires persistent database', 503);
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:media:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || id.length > 64) {
      return apiError('Missing id', 400);
    }

    const mediaFile = await db.mediaFile.findUnique({ where: { id } });

    if (mediaFile) {
      // ── D3: driver-aware delete (blob URL or local path), containment asserted ──
      const removed = await deleteObject(mediaFile.url);
      if (!removed) {
        log.warn('media object missing or outside storage root; deleting DB row only', {
          url: mediaFile.url,
        });
      }

      await db.mediaFile.delete({ where: { id } });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('media delete failed', { error });
    return apiError('Delete failed', 500);
  }
}