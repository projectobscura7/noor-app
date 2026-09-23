import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('bookmarks');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

/**
 * Phase B4: all reads/writes are scoped to the session user.
 * Anonymous visitors operate on the legacy `userId=null` bucket
 * (preserves offline-first behavior; logged-in users are fully isolated).
 */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }
  const userId = await getSessionUserId();
  try {
    const bookmarks = await db.bookmark.findMany({
      where: { userId: userId ?? null },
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
  if (!(await checkRateLimit(`bookmarks:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  const userId = await getSessionUserId();
  try {
    const body = await request.json();
    const { surahNumber, ayahNumber, collectionId, note } = body;

    if (!surahNumber || !ayahNumber) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    if (surahNumber < 1 || surahNumber > 114) {
      return NextResponse.json({ error: 'Invalid surah number (1-114)' }, { status: 400 });
    }

    // Logged-in users may only file bookmarks into their own collections
    if (collectionId && userId) {
      const owned = await db.bookmarkCollection.findFirst({
        where: { id: collectionId, userId },
      });
      if (!owned) {
        return NextResponse.json({ error: 'Invalid collectionId' }, { status: 400 });
      }
    }

    const bookmark = await db.bookmark.create({
      data: { userId, surahNumber, ayahNumber, collectionId, note },
      include: { collection: true },
    });

    return NextResponse.json(bookmark, { status: 201 });
  } catch (error) {
    log.error('create failed', { error });
    return NextResponse.json({ error: 'Failed to create bookmark' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  // A6: throttle public writes (per IP, 30/min)
  if (!(await checkRateLimit(`bookmarks-del:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  const userId = await getSessionUserId();
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const surahNumber = parseInt(searchParams.get('surah') || '');
    const ayahNumber = parseInt(searchParams.get('ayah') || '');

    // A7/B4: preferred — delete exactly one bookmark by id, with ownership check
    if (id) {
      const existing = await db.bookmark.findUnique({ where: { id } });
      if (!existing || (existing.userId ?? null) !== (userId ?? null)) {
        return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
      }
      await db.bookmark.delete({ where: { id } });
      return NextResponse.json({ success: true });
    }

    // Legacy surah/ayah mode (offline-first client), scoped to the caller
    if (isNaN(surahNumber) || isNaN(ayahNumber)) {
      return NextResponse.json({ error: 'Invalid surah or ayah number (or missing id)' }, { status: 400 });
    }

    await db.bookmark.deleteMany({
      where: { surahNumber, ayahNumber, userId: userId ?? null },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
}