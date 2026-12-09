/**
 * Dynamic serving for admin-uploaded files.
 *
 * Next indexes `public/` once at server start in production, so a file written
 * to `public/` *after* startup is not in `publicFolderItems` and returns 404.
 * Uploaded media therefore cannot rely on static serving. These routes stream
 * the file from disk on demand (with Range support) and use the same immutable
 * cache policy as the bundled assets.
 *
 * The deploy script makes `public/{uploads,media,images,covers,books}` symlinks
 * into a durable directory, so uploads survive releases; these routes read
 * through those symlinks.
 */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { NextResponse } from 'next/server';
import { parseRange } from '@/lib/http-range';

/** Folders the admin upload API is allowed to write to. */
export const PUBLIC_MEDIA_FOLDERS = ['uploads', 'media', 'images', 'covers', 'books'] as const;
export type PublicMediaFolder = (typeof PUBLIC_MEDIA_FOLDERS)[number];

const CONTENT_TYPES: Record<string, string> = {
  '.avif': 'image/avif',
  '.css': 'text/css; charset=utf-8',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.epub': 'application/epub+zip',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.oga': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

export function contentTypeFor(filePath: string): string {
  return CONTENT_TYPES[extname(filePath).toLowerCase()] || 'application/octet-stream';
}

/**
 * Resolve URL path segments inside `root`. Returns null for empty paths,
 * traversal attempts, hidden files, backslashes, or any resolved escape.
 */
export function resolveMediaFile(root: string, segments: string[]): string | null {
  if (segments.length === 0) return null;
  for (const segment of segments) {
    if (
      !segment ||
      segment === '.' ||
      segment === '..' ||
      segment.startsWith('.') ||
      segment.includes('\\') ||
      segment.includes('\0')
    ) {
      return null;
    }
  }
  const full = resolve(root, ...segments);
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

function notFound(): NextResponse {
  return new NextResponse('Not found', {
    status: 404,
    headers: { 'Cache-Control': 'no-store' },
  });
}

/**
 * Stream a local media file. `root` is the folder that contains the file (for
 * example `<cwd>/public/uploads`); `segments` are the URL path segments.
 */
export async function buildMediaFileResponse(
  root: string,
  request: Request,
  segments: string[]
): Promise<NextResponse> {
  const filePath = resolveMediaFile(root, segments);
  if (!filePath) return notFound();

  let stats;
  try {
    stats = await stat(filePath);
  } catch {
    return notFound();
  }
  if (!stats.isFile()) return notFound();

  const headers: Record<string, string> = {
    'Content-Type': contentTypeFor(filePath),
    'Cache-Control': 'public, max-age=31536000, immutable',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };

  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    const range = parseRange(rangeHeader, stats.size);
    if (!range) {
      return new NextResponse(null, {
        status: 416,
        headers: { ...headers, 'Content-Range': `bytes */${stats.size}` },
      });
    }
    headers['Content-Length'] = String(range.end - range.start + 1);
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${stats.size}`;
    const stream = Readable.toWeb(
      createReadStream(filePath, { start: range.start, end: range.end })
    ) as unknown as ReadableStream<Uint8Array>;
    return new NextResponse(stream, { status: 206, headers });
  }

  headers['Content-Length'] = String(stats.size);
  const stream = Readable.toWeb(
    createReadStream(filePath)
  ) as unknown as ReadableStream<Uint8Array>;
  return new NextResponse(stream, { status: 200, headers });
}

/** Route entry point: serve a file from `<cwd>/public/<folder>`. */
export function servePublicMedia(
  request: Request,
  folder: PublicMediaFolder,
  segments: string[]
): Promise<NextResponse> {
  return buildMediaFileResponse(resolve(process.cwd(), 'public', folder), request, segments);
}
