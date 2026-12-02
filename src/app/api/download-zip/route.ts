/**
 * Setup export — serves `public/noor-app.zip` for the admin Setup/Export view.
 *
 * D2: streamed from disk instead of `readFileSync` (which blocked the event loop
 * for the whole file) with Range support so downloads can resume.
 */
import { NextRequest, NextResponse } from 'next/server';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { join } from 'path';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('download-zip');

// D6: streaming a large zip needs a generous function budget
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  // 31 MB per request — cap the damage from a download loop.
  if (!(await checkRateLimit(`download-zip:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const zipPath = join(process.cwd(), 'public', 'noor-app.zip');

  let fileStat;
  try {
    fileStat = await stat(zipPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      // Archive intentionally absent (e.g. not regenerated) — actionable 404.
      return NextResponse.json({ error: 'Archive not available' }, { status: 404 });
    }
    log.error('zip stat failed', { error });
    return NextResponse.json({ error: 'Failed to read archive' }, { status: 500 });
  }

  const total = fileStat.size;
  if (total === 0) {
    return NextResponse.json({ error: 'Archive is empty' }, { status: 503 });
  }

  let start = 0;
  let end = total - 1;
  let status = 200;

  const range = request.headers.get('range');
  if (range) {
    const m = range.match(/^bytes=(\d*)-(\d*)$/);
    if (!m) {
      return new NextResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    if (!m[1] && !m[2]) {
      return new NextResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    if (!m[1]) {
      // Suffix range: bytes=-N → last N bytes
      const suffix = parseInt(m[2], 10);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        return new NextResponse(null, {
          status: 416,
          headers: { 'Content-Range': `bytes */${total}` },
        });
      }
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = parseInt(m[1], 10);
      if (m[2]) end = Math.min(parseInt(m[2], 10), total - 1);
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= total) {
      return new NextResponse(null, {
        status: 416,
        headers: { 'Content-Range': `bytes */${total}` },
      });
    }
    status = 206;
  }

  try {
    const nodeStream = createReadStream(zipPath, { start, end });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    const headers: Record<string, string> = {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="noor-app.zip"',
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    };
    if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${total}`;

    return new NextResponse(webStream, { status, headers });
  } catch (error) {
    log.error('zip stream failed', { error });
    return NextResponse.json({ error: 'Failed to stream archive' }, { status: 500 });
  }
}
