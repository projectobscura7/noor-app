import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { deleteObject } from '@/lib/storage';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/ebooks/[id]');

// D6: uploads/large deletes need a generous function budget
export const maxDuration = 60;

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

  try {
    const body = await request.json();

    const existing = await db.ebook.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: 'Ebook not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};
    if (body.title !== undefined) updateData.title = body.title;
    if (body.author !== undefined) updateData.author = body.author;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.content !== undefined) updateData.content = body.content;
    if (body.category !== undefined) updateData.category = body.category;
    if (body.language !== undefined) updateData.language = body.language;
    if (body.pages !== undefined) updateData.pages = body.pages ? parseInt(body.pages as string, 10) : null;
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