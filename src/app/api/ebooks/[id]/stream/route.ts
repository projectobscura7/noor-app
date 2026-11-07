import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { createReadStream } from 'fs';
import { stat } from 'fs/promises';
import { Readable } from 'stream';
import { join, resolve, sep } from 'path';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { isAllowedEbookUrl } from '@/lib/url-allowlist';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('ebooks/stream');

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

/** RFC 7233 single-range parser. Returns null for absent/multi-range requests. */
function parseRange(range: string, total: number): { start: number; end: number } | null {
  // Only the first single range is honored; multi-range (comma) is rejected.
  if (range.includes(',')) return null;
  const m = range.match(/^bytes=(\d*)-(\d*)$/);
  if (!m) return null;

  if (m[1] === '' && m[2] === '') return null;
  if (m[1] === '') {
    // Suffix range: last N bytes — previously served the FIRST N bytes (F025)
    const suffix = parseInt(m[2], 10);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    if (suffix >= total) return { start: 0, end: total - 1 };
    return { start: total - suffix, end: total - 1 };
  }
  const start = parseInt(m[1], 10);
  const end = m[2] !== '' ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) return null;
  return { start, end };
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
  // F018/F178: unthrottled streaming was an open bandwidth relay.
  if (!(await checkRateLimit(`ebook-stream:${getClientIp(request)}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid id' }, { status: 400 });
  }

  let ebook: { id: string; title: string; fileName: string; fileUrl: string; mimeType: string } | null = null;

  if (await isDbAvailable()) {
    try { ebook = await db.ebook.findUnique({ where: { id } }) as any; }
    catch (error) { log.error('db lookup failed', { id, error }); }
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
        const parsed = parseRange(range, total);
        if (parsed === null) {
          return new NextResponse(null, {
            status: 416,
            headers: { 'Content-Range': `bytes */${total}` },
          });
        }
        start = parsed.start;
        end = parsed.end;
        status = 206;
      }

      const nodeStream = createReadStream(filePath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      const headers: Record<string, string> = {
        'Content-Type': ebook.mimeType || 'application/pdf',
        // M6: DB-stored mimeType is never executed in the browser's sniffing path
        'X-Content-Type-Options': 'nosniff',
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
    } catch (error) {
      log.error('local stream failed', { id, error });
      return NextResponse.json({ error: 'File not readable' }, { status: 500 });
    }
  }

  // External URL — proxy through server.
  // A5 + F004: the allowlist is re-checked on EVERY redirect hop; `redirect:
  // 'manual'` prevents silently landing on an internal host.
  try {
    const upstreamHeaders: Record<string, string> = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36', 'Accept': 'application/pdf,*/*' };
    if (range) upstreamHeaders['Range'] = range;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);

    let url = ebook.fileUrl;
    let upstreamRes: Response | null = null;
    const MAX_REDIRECTS = 3;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      if (!isAllowedEbookUrl(url)) {
        clearTimeout(timeout);
        return NextResponse.json({ error: 'URL not allowed' }, { status: 403 });
      }
      upstreamRes = await fetch(url, { headers: upstreamHeaders, redirect: 'manual', signal: controller.signal });
      if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
        const location = upstreamRes.headers.get('location');
        if (!location) {
          clearTimeout(timeout);
          return NextResponse.json({ error: 'Upstream redirect without location' }, { status: 502 });
        }
        url = new URL(location, url).toString();
        continue;
      }
      break;
    }
    clearTimeout(timeout);
    if (!upstreamRes) return NextResponse.json({ error: 'Upstream unreachable' }, { status: 502 });
    if (!upstreamRes.ok && upstreamRes.status !== 206) {
      log.warn('upstream error', { id, status: upstreamRes.status });
      return NextResponse.json({ error: `Upstream ${upstreamRes.status}` }, { status: 502 });
    }
    const headers = new Headers();
    headers.set('Content-Type', ebook.mimeType || 'application/pdf');
    headers.set('X-Content-Type-Options', 'nosniff');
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
    log.error('upstream fetch failed', { id, error });
    return NextResponse.json({ error: 'Fetch failed' }, { status: 502 });
  }
}
