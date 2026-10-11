import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { kvDelete } from '@/lib/kv';

export const maxDuration = 30;

async function checkDb() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  return null;
}

function requireAuth(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const includeInactive = searchParams.get('all') === 'true';

  const reciters = await db.reciter.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });

  return NextResponse.json({ reciters });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const body = await request.json();
    const { id, name, nameArabic, style, quality = [64, 128], folder, surahUrl, isActive = true, sortOrder = 0 } = body;

    if (!id || !name || !nameArabic || !style) {
      return NextResponse.json({ error: 'id, name, nameArabic, and style are required' }, { status: 400 });
    }

    if (!/^[a-z.]+$/.test(id)) {
      return NextResponse.json({ error: 'id must be lowercase with dots (e.g., ar.alafasy)' }, { status: 400 });
    }

    const reciter = await db.reciter.upsert({
      where: { id },
      update: { name, nameArabic, style, quality, folder: folder ?? null, surahUrl: surahUrl ?? null, isActive, sortOrder },
      create: { id, name, nameArabic, style, quality, folder: folder ?? null, surahUrl: surahUrl ?? null, isActive, sortOrder },
    });

    await kvDelete(['reciters:public']);

    return NextResponse.json({ reciter }, { status: 201 });
  } catch (error) {
    if ((error as any).code === 'P2002') {
      return NextResponse.json({ error: 'Reciter with this id already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create/update reciter' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  try {
    await db.reciter.delete({ where: { id } });
    await kvDelete(['reciters:public']);
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as any).code === 'P2025') {
      return NextResponse.json({ error: 'Reciter not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to delete reciter' }, { status: 500 });
  }
}