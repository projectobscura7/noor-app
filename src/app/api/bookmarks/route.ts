import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('bookmarks');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const createSchema = z.object({
  surahNumber: z.coerce.number().int().min(1).max(114),
  ayahNumber: z.coerce.number().int().min(1),
  collectionId: z.string().min(1).max(64).optional(),
  note: z.string().max(2000).optional(),
});

/**
 * Phase B4: all reads/writes are scoped to the session user.
 * Anonymous visitors operate on the legacy `userId=null` bucket
 * (preserves offline-first behavior; logged-in users are fully isolated).
 */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();
  try {
    const bookmarks = await db.bookmark.findMany({
      where: { userId: userId ?? null },
      orderBy: { createdAt: 'desc' },
      include: { collection: true },
    });
    return NextResponse.json(bookmarks, { headers: NO_STORE });
  } catch (error) {
    // Distinguish "no bookmarks" from "DB is down" (was a masked 200 []).
    log.error('list failed', { error });
    return NextResponse.json({ error: 'Failed to load bookmarks' }, { status: 500 });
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
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { surahNumber, ayahNumber, collectionId, note } = parsed.data;

    // Ownership check for EVERYONE, including anonymous visitors (F017):
    // anonymous bookmarks may only go into the anonymous bucket's own
    // collections — never into an authenticated user's collection.
    if (collectionId) {
      const owned = await db.bookmarkCollection.findFirst({
        where: { id: collectionId, userId: userId ?? null },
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
    const surahParam = searchParams.get('surah');
    const ayahParam = searchParams.get('ayah');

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
    const surahNumber = Number(surahParam);
    const ayahNumber = Number(ayahParam);
    if (!Number.isInteger(surahNumber) || !Number.isInteger(ayahNumber) || surahNumber < 1 || surahNumber > 114 || ayahNumber < 1) {
      return NextResponse.json({ error: 'Invalid surah or ayah number (or missing id)' }, { status: 400 });
    }

    await db.bookmark.deleteMany({
      where: { surahNumber, ayahNumber, userId: userId ?? null },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
}
