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

const log = createLogger('download-zip');

// D6: streaming a large zip needs a generous function budget
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const zipPath = join(process.cwd(), 'public', 'noor-app.zip');
    const fileStat = await stat(zipPath);
    const total = fileStat.size;

    let start = 0;
    let end = total - 1;
    let status = 200;

    const range = request.headers.get('range');
    if (range) {
      const m = range.match(/bytes=(\d*)-(\d*)/);
      if (m) {
        if (m[1]) start = parseInt(m[1], 10);
        if (m[2]) end = Math.min(parseInt(m[2], 10), total - 1);
        if (start > end || start >= total) {
          return new NextResponse(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          });
        }
        status = 206;
      }
    }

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
    log.error('zip download failed', { error });
    return NextResponse.json(
      { error: 'File not found' },
      { status: 404 }
    );
  }
}
