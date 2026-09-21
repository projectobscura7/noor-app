import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { readFile } from 'fs/promises';
import { join } from 'path';
import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { isAllowedEbookUrl } from '@/lib/url-allowlist';

export async function GET(
  _request: NextRequest,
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

  if (await isDbAvailable()) { try { await db.ebook.update({ where: { id }, data: { downloads: { increment: 1 } } }); } catch {} }

  if (ebook.fileUrl.startsWith('http')) {
    // A5: SSRF guard — only https + allowlisted ebook domains may be redirected to
    if (!isAllowedEbookUrl(ebook.fileUrl)) {
      return NextResponse.json({ error: 'URL not allowed' }, { status: 403 });
    }
    return NextResponse.redirect(ebook.fileUrl, { status: 302 });
  }

  try {
    const fileBuffer = await readFile(join(process.cwd(), 'public', ebook.fileUrl));
    const friendlyName = ebook.title.replace(/[^a-zA-Z0-9._-]/g, '_');
    const ext = ebook.fileName.substring(ebook.fileName.lastIndexOf('.')) || '.pdf';
    return new NextResponse(fileBuffer, { status: 200, headers: { 'Content-Type': ebook.mimeType || 'application/octet-stream', 'Content-Disposition': `attachment; filename="${friendlyName}${ext}"`, 'Content-Length': String(fileBuffer.length), 'Cache-Control': 'private, no-cache' } });
  } catch { return NextResponse.json({ error: 'File not readable' }, { status: 500 }); }
}
