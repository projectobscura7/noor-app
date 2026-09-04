import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { unlink, readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { checkAdminAuth } from '@/lib/admin-auth';

async function updateManifest() {
  try {
    if (!(await isDbAvailable())) return;
    const ebooks = await db.ebook.findMany({ orderBy: { createdAt: 'desc' } });
    const manifestDir = join(process.cwd(), 'public', 'books');
    await mkdir(manifestDir, { recursive: true });
    await writeFile(
      join(manifestDir, 'manifest.json'),
      JSON.stringify(ebooks, null, 2)
    );
  } catch {
    // Non-critical
  }
}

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

  try {
    const { id } = await params;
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

    await updateManifest();

    return NextResponse.json(ebook);
  } catch (error) {
    console.error('Ebook update error:', error);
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

  try {
    const { id } = await params;
    const ebook = await db.ebook.findUnique({ where: { id } });

    if (ebook) {
      // Remove file from public/books/
      try {
        const filePath = join(process.cwd(), 'public', ebook.fileUrl);
        await unlink(filePath);
      } catch {
        // File may not exist, continue with DB deletion
      }

      await db.ebook.delete({ where: { id } });
    }

    await updateManifest();

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Ebook delete error:', error);
    return NextResponse.json({ error: 'Delete failed' }, { status: 500 });
  }
}