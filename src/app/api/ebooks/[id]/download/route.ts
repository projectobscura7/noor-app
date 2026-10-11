/**
 * Ebook download endpoint.
 *
 * D2: local files are streamed from disk (createReadStream → Web stream) instead
 * of being read fully into memory, so large PDFs no longer spike RSS or delay
 * TTFB. Path containment is asserted before opening the file (defense in depth
 * for DB-supplied URLs). `?track=0` skips the download counter.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { join, resolve, sep } from 'path';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { isAllowedEbookUrl } from '@/lib/url-allowlist';

// D6: large files need a generous function budget on Vercel
export const maxDuration = 60;

const PUBLIC_ROOT = resolve(process.cwd(), 'public');

/** Resolve a stored relative URL to an absolute path inside `public/`. */
function resolveInsidePublic(relPath: string): string | null {
  const full = resolve(PUBLIC_ROOT, relPath.replace(/^[/\\]+/, ''));
  if (full !== PUBLIC_ROOT && !full.startsWith(PUBLIC_ROOT + sep)) return null;
  return full;
}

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

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  let ebook: { title: string; fileName: string; fileUrl: string; fileSize: number; mimeType: string } | null = null;

  if (await isDbAvailable()) {
    try { ebook = await db.ebook.findUnique({ where: { id } }) as any; } catch {}
  }
  if (!ebook) {
    const s = STATIC_EBOOKS.find(b => b.id === id);
    if (s) ebook = { title: s.title, fileName: s.fileName, fileUrl: s.fileUrl, fileSize: s.fileSize, mimeType: 'application/pdf' };
  }
  if (!ebook || !ebook.fileUrl) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const track = new URL(request.url).searchParams.get('track') !== '0';
  if (track && (await isDbAvailable())) {
    try { await db.ebook.update({ where: { id }, data: { downloads: { increment: 1 } } }); } catch {}
  }

  if (ebook.fileUrl.startsWith('http')) {
    // A5: SSRF guard — only https + allowlisted ebook domains may be redirected to
    if (!isAllowedEbookUrl(ebook.fileUrl)) {
      return NextResponse.json({ error: 'URL not allowed' }, { status: 403 });
    }
    return NextResponse.redirect(ebook.fileUrl, { status: 302 });
  }

  try {
    const filePath = resolveInsidePublic(ebook.fileUrl);
    if (!filePath) {
      return NextResponse.json({ error: 'Invalid stored path' }, { status: 400 });
    }

    const fileStat = await stat(filePath);
    const friendlyName = ebook.title.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = ebook.fileName.substring(ebook.fileName.lastIndexOf('.')) || '.pdf';

    // D2: stream instead of buffering the whole file
    const nodeStream = createReadStream(filePath);
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        'Content-Type': ebook.mimeType || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${friendlyName}${ext}"`,
        'Content-Length': String(fileStat.size),
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'private, no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range',
        'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Disposition',
      },
    });
  } catch { return NextResponse.json({ error: 'File not readable' }, { status: 500 }); }
}

