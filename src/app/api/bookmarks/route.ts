import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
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
 * All reads/writes are scoped to the caller:
 * - signed-in users → `userId`
 * - anonymous visitors → a signed device id in `anonymousId` (F031), so one
 *   visitor can never read or delete another visitor's bookmarks.
 */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const bookmarks = await db.bookmark.findMany({
      where: owner,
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
    const parsed = await parseJsonBody(request, createSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { surahNumber, ayahNumber, collectionId, note } = parsed.data;
    const owner = await resolveDataOwner(userId);

    // Ownership check for EVERYONE, including anonymous visitors (F017):
    // a collection may only be used by its own owner.
    if (collectionId) {
      const owned = await db.bookmarkCollection.findFirst({
        where: { id: collectionId, ...owner },
      });
      if (!owned) {
        return NextResponse.json({ error: 'Invalid collectionId' }, { status: 400 });
      }
    }

    // Idempotent retry: the same ayah in the same collection is one bookmark.
    // A partial unique index backs this check against concurrent requests.
    const where = {
      ...owner,
      surahNumber,
      ayahNumber,
      collectionId: collectionId ?? null,
    };
    const existing = await db.bookmark.findFirst({
      where,
      include: { collection: true },
    });
    if (existing) {
      return NextResponse.json(existing);
    }

    try {
      const bookmark = await db.bookmark.create({
        data: { ...owner, surahNumber, ayahNumber, collectionId, note },
        include: { collection: true },
      });

      return NextResponse.json(bookmark, { status: 201 });
    } catch (error) {
      // Concurrent retry lost the race — return the row that won.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await db.bookmark.findFirst({
          where,
          include: { collection: true },
        });
        if (raced) return NextResponse.json(raced);
      }
      throw error;
    }
  } catch (error) {
    log.error('create failed', { error });
    return NextResponse.json({ error: 'Failed to create bookmark' }, { status: 500 });
  }
}

const patchSchema = z
  .object({
    note: z.string().max(2000).nullable().optional(),
    collectionId: z.string().min(1).max(64).nullable().optional(),
  })
  .refine((data) => data.note !== undefined || data.collectionId !== undefined, {
    message: 'Nothing to update',
  });

/**
 * PATCH /api/bookmarks?id= — update a note or move a bookmark between
 * collections. Moving onto an existing (surah, ayah, collection) merges the
 * two rows instead of violating the partial unique index.
 */
export async function PATCH(request: NextRequest) {
  if (!(await checkRateLimit(`bookmarks-patch:${getClientIp(request)}`, { limit: 30 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  const userId = await getSessionUserId();
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id || id.length > 64) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 });
    }

    const parsed = await parseJsonBody(request, patchSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { note, collectionId } = parsed.data;
    const owner = await resolveDataOwner(userId);

    const existing = await db.bookmark.findUnique({ where: { id } });
    const owned =
      existing &&
      existing.userId === owner.userId &&
      existing.anonymousId === owner.anonymousId;
    if (!owned) {
      return NextResponse.json({ error: 'Bookmark not found' }, { status: 404 });
    }

    if (collectionId) {
      const collection = await db.bookmarkCollection.findFirst({
        where: { id: collectionId, ...owner },
      });
      if (!collection) {
        return NextResponse.json({ error: 'Invalid collectionId' }, { status: 400 });
      }
    }

    // Moving onto an existing bookmark for the same ayah: merge into it.
    if (collectionId !== undefined && collectionId !== existing.collectionId) {
      const duplicate = await db.bookmark.findFirst({
        where: {
          ...owner,
          surahNumber: existing.surahNumber,
          ayahNumber: existing.ayahNumber,
          collectionId: collectionId ?? null,
        },
        include: { collection: true },
      });
      if (duplicate && duplicate.id !== id) {
        const mergedNote = note !== undefined ? note : (existing.note ?? duplicate.note);
        const updated = await db.bookmark.update({
          where: { id: duplicate.id },
          data: { ...(mergedNote !== undefined ? { note: mergedNote } : {}) },
          include: { collection: true },
        });
        await db.bookmark.delete({ where: { id } });
        return NextResponse.json(updated);
      }
    }

    const updated = await db.bookmark.update({
      where: { id },
      data: {
        ...(note !== undefined ? { note } : {}),
        ...(collectionId !== undefined ? { collectionId } : {}),
      },
      include: { collection: true },
    });

    return NextResponse.json(updated);
  } catch (error) {
    log.error('update failed', { error });
    return NextResponse.json({ error: 'Failed to update bookmark' }, { status: 500 });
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
    const owner = await resolveDataOwner(userId);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const surahParam = searchParams.get('surah');
    const ayahParam = searchParams.get('ayah');

    // A7/B4: preferred — delete exactly one bookmark by id, with ownership check
    if (id) {
      const existing = await db.bookmark.findUnique({ where: { id } });
      const owned =
        existing &&
        existing.userId === owner.userId &&
        existing.anonymousId === owner.anonymousId;
      if (!owned) {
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
      where: { surahNumber, ayahNumber, ...owner },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    log.error('delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete bookmark' }, { status: 500 });
  }
}
