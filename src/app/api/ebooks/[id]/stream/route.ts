import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { join, resolve, sep } from 'path';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { isAllowedEbookUrl } from '@/lib/url-allowlist';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// D6: long-lived streaming responses
export const maxDuration = 60;

const PUBLIC_ROOT = resolve(process.cwd(), 'public');

/** Resolve a stored relative path, refusing anything outside `public/`. */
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

  let ebook: { id: string; title: string; fileName: string; fileUrl: string; mimeType: string } | null = null;

  if (await isDbAvailable()) {
    try { ebook = await db.ebook.findUnique({ where: { id } }) as any; } catch {}
  }
  if (!ebook) {
    const s = STATIC_EBOOKS.find(b => b.id === id);
    if (s) ebook = { id: s.id, title: s.title, fileName: s.fileName, fileUrl: s.fileUrl, mimeType: 'application/pdf' };
  }
  if (!ebook || !ebook.fileUrl) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const range = request.headers.get('range');

  // Local file — stream from disk (no full buffering in memory)
  if (!ebook.fileUrl.startsWith('http')) {
    try {
      // D2: containment check before opening the file (defense in depth)
      const filePath = resolveInsidePublic(ebook.fileUrl);
      if (!filePath) {
        return NextResponse.json({ error: 'Invalid stored path' }, { status: 400 });
      }
      const fileStat = await stat(filePath);
      const total = fileStat.size;

      let start = 0;
      let end = total - 1;
      let status = 200;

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

      const nodeStream = createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      const headers: Record<string, string> = {
        'Content-Type': ebook.mimeType || 'application/pdf',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(end - start + 1),
        'Cache-Control': 'public, max-age=3600',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range',
        'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
      };
      if (status === 206) {
        headers['Content-Range'] = `bytes ${start}-${end}/${total}`;
      }

      return new NextResponse(webStream, { status, headers });
    } catch { return NextResponse.json({ error: 'File not readable' }, { status: 500 }); }
  }

  // External URL — proxy through server
  // A5: SSRF guard — only https + allowlisted ebook domains may be proxied
  if (!isAllowedEbookUrl(ebook.fileUrl)) {
    return NextResponse.json({ error: 'URL not allowed' }, { status: 403 });
  }
  try {
    const upstreamHeaders: Record<string, string> = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', 'Accept': 'application/pdf,*/*' };
    if (range) upstreamHeaders['Range'] = range;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    const upstreamRes = await fetch(ebook.fileUrl, { headers: upstreamHeaders, redirect: 'follow', signal: controller.signal });
    clearTimeout(timeout);
    if (!upstreamRes.ok && upstreamRes.status !== 206) return NextResponse.json({ error: `Upstream ${upstreamRes.status}` }, { status: 502 });
    const headers = new Headers();
    headers.set('Content-Type', ebook.mimeType || 'application/pdf');
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Cache-Control', 'public, max-age=3600');
    headers.set('Access-Control-Allow-Origin', '*');
    headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Range');
    headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges');
    const cr = upstreamRes.headers.get('content-range'); const cl = upstreamRes.headers.get('content-length');
    if (cr) headers.set('Content-Range', cr); if (cl) headers.set('Content-Length', cl);
    // D2: pass the upstream body through unbuffered
    if (!upstreamRes.body) {
      return NextResponse.json({ error: 'Upstream returned no body' }, { status: 502 });
    }
    return new NextResponse(upstreamRes.body, { status: upstreamRes.status, headers });
  } catch (error: any) {
    if (error?.name === 'AbortError') return NextResponse.json({ error: 'Timeout' }, { status: 504 });
    return NextResponse.json({ error: 'Fetch failed' }, { status: 502 });
  }
}
