import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { deleteObject } from '@/lib/storage';
import { createLogger } from '@/lib/logger';
import { sanitizeRichHtml } from '@/lib/sanitize-html';

const log = createLogger('admin/ebooks/[id]');

// D6: uploads/large deletes need a generous function budget
export const maxDuration = 60;

// Field whitelist + coercion (F127/L3): `featured: "false"` previously coerced
// to true; `pages` accepted arbitrary strings.
const updateSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  author: z.string().trim().max(200).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  content: z.string().max(2_000_000).nullable().optional(),
  category: z.string().trim().max(100).optional(),
  language: z.string().trim().max(50).optional(),
  pages: z.coerce.number().int().min(1).max(10000).nullable().optional(),
  featured: z.boolean().optional(),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(
      { error: 'Requires persistent database (not available on Vercel serverless)' },
      { status: 503 }
    );
  }

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid ebook id' }, { status: 400 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:ebooks:put:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const body = parsed.data;

    const existing = await db.ebook.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.title !== undefined) updateData.title = body.title;
    if (body.author !== undefined) updateData.author = body.author;
    if (body.description !== undefined) updateData.description = body.description;
    // F003: sanitize rich HTML on update too.
    if (body.content !== undefined) updateData.content = sanitizeRichHtml(body.content);
    if (body.category !== undefined) updateData.category = body.category;
    if (body.language !== undefined) updateData.language = body.language;
    if (body.pages !== undefined) updateData.pages = body.pages;
    if (body.featured !== undefined) updateData.featured = body.featured;

    const ebook = await db.ebook.update({
      where: { id },
      data: updateData,
    });

    log.info('ebook updated', { id });
    return NextResponse.json(ebook);
  } catch (error) {
    log.error('ebook update failed', { id, error });
    return NextResponse.json({ error: 'Update failed' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(
      { error: 'Requires persistent database (not available on Vercel serverless)' },
      { status: 503 }
    );
  }

  const { id } = await params;
  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'Invalid ebook id' }, { status: 400 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:ebooks:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const ebook = await db.ebook.findUnique({ where: { id } });

    if (ebook) {
      // D3: driver-aware delete (local path or blob URL), containment asserted
      const removed = await deleteObject(ebook.fileUrl);
      if (!removed) {
        log.warn('ebook object missing or outside storage root; deleting DB row only', {
          fileUrl: ebook.fileUrl,
        });
      }

      await db.ebook.delete({ where: { id } });
    }

    log.info('ebook deleted', { id });
    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('ebook delete failed', { id, error });
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
  }
}