import { NextRequest, NextResponse } from 'next/server';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { apiError, apiNotFound, apiRateLimited } from '@/lib/api-response';
import { checkAdminAuth } from '@/lib/admin-auth';
import { db, isDbAvailable } from '@/lib/db';
import { resolveDhikrMediaPath } from '@/lib/dhikr-media';
import { parseRange } from '@/lib/http-range';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('dhikr/media');

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range',
      'Access-Control-Max-Age': '86400',
    },
  });
}

async function serve(
  request: NextRequest,
  params: Promise<{ id: string }>,
  headOnly: boolean
) {
  if (!(await checkRateLimit(`dhikr-media:${getClientIp(request)}`, { limit: 600, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);
  if (!(await isDbAvailable())) return apiError('Database unavailable', 503);

  let item: { id: string; published: boolean; mediaKey: string | null; mimeType: string | null } | null = null;
  try {
    item = await db.dhikrContent.findUnique({
      where: { id },
      select: { id: true, published: true, mediaKey: true, mimeType: true },
    });
  } catch (error) {
    log.error('lookup failed', { id, error });
    return apiError('Database unavailable', 503);
  }

  if (!item || !item.mediaKey) return apiNotFound();
  if (!item.published && !checkAdminAuth(request)) return apiNotFound();

  let filePath: string;
  try {
    filePath = resolveDhikrMediaPath(item.mediaKey);
  } catch {
    return apiError('Invalid stored path', 400);
  }

  let total: number;
  try {
    total = (await stat(filePath)).size;
  } catch {
    log.warn('media file missing', { id });
    return apiNotFound();
  }

  const range = request.headers.get('range');
  let start = 0;
  let end = total - 1;
  let status = 200;

  if (range) {
    const parsed = parseRange(range, total);
    if (!parsed) {
      return new NextResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    start = parsed.start;
    end = parsed.end;
    status = 206;
  }

  const headers: Record<string, string> = {
    'Content-Type': item.mimeType || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': 'inline',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Cache-Control': item.published ? 'public, max-age=3600' : 'private, no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
  };
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

  if (headOnly) {
    return new NextResponse(null, { status, headers });
  }

  const nodeStream = createReadStream(filePath, { start, end });
  const webStream = Readable.toWeb(nodeStream) as ReadableStream;
  return new NextResponse(webStream, { status, headers });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return serve(request, params, false);
}

export async function HEAD(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return serve(request, params, true);
}
