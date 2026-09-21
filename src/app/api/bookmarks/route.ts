import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }
  try {
    const bookmarks = await db.bookmark.findMany({
      orderBy: { createdAt: 'desc' },
      include: { collection: true },
    });
    return NextResponse.json(bookmarks);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 30/min)
  if (!checkRateLimit(`bookmarks:${getClientIp(request)}`, { limit: 30 })) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  try {
    const body = await request.json();
    const { surahNumber, ayahNumber, collectionId, note } = body;

    if (!surahNumber || !ayahNumber) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (surahNumber < 1 || surahNumber > 114) {
      return NextResponse.json({ error: 'Invalid surah number (1-114)' }, { status: 400 });
    }

    const bookmark = await db.bookmark.create({
      data: { surahNumber, ayahNumber, collectionId, note },
      include: { collection: true },
    });

    return NextResponse.json(bookmark, { status: 201 });
  } catch (error) {
    console.error('Bookmark create error:', error);
    return NextResponse.json({ error: 'Failed to create bookmark' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  // A6: throttle public writes (per IP, 30/min)
  if (!checkRateLimit(`bookmarks-del:${getClientIp(request)}`, { limit: 30 })) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const surahNumber = parseInt(searchParams.get('surah') || '');
    const ayahNumber = parseInt(searchParams.get('ayah') || '');

    // A7: preferred — delete exactly one bookmark by id, 404 when absent
    if (id) {
      const existing = await db.bookmark.findUnique({ where: { id } });
      if (!existing) {
        return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
      }
      await db.bookmark.delete({ where: { id } });
      return NextResponse.json({ success: true });
    }

    // Legacy surah/ayah mode (used by the offline-first client). deleteMany is
    // intentional here: the client identifies bookmarks by (surah, ayah) pair.
    if (isNaN(surahNumber) || isNaN(ayahNumber)) {
      return NextResponse.json({ error: 'Invalid surah or ayah number (or missing id)' }, { status: 400 });
    }

    await db.bookmark.deleteMany({
      where: { surahNumber, ayahNumber },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
}