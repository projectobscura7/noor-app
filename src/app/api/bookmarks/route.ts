import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';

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
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const surahNumber = parseInt(searchParams.get('surah') || '');
    const ayahNumber = parseInt(searchParams.get('ayah') || '');

    if (isNaN(surahNumber) || isNaN(ayahNumber)) {
      return NextResponse.json({ error: 'Invalid surah or ayah number' }, { status: 400 });
    }

    await db.bookmark.deleteMany({
      where: { surahNumber, ayahNumber },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
}