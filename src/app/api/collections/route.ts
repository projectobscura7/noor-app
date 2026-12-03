import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { apiDatabaseUnavailable, apiError, apiErrorWithDetails, apiRateLimited } from '@/lib/api-response';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('collections');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

const createSchema = z.object({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(1000).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).max(7).optional(),
});

/** Collections are scoped to the caller (signed-in user or anonymous device). */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([], { headers: NO_STORE });
  }
  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const collections = await db.bookmarkCollection.findMany({
      where: owner,
      orderBy: { createdAt: 'desc' },
      include: { bookmarks: true },
    });
    return NextResponse.json(collections, { headers: NO_STORE });
  } catch (error) {
    log.error('list failed', { error });
    return apiError('Failed to load collections', 500);
  }
}

export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 20/min — collection creation is rare)
  if (!(await checkRateLimit(`collections:${getClientIp(request)}`, { limit: 20 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) {
    return apiDatabaseUnavailable();
  }
  const userId = await getSessionUserId();
  try {
    const parsed = await parseJsonBody(request, createSchema);
    if (!parsed.success) {
      return apiErrorWithDetails('Invalid request', parsed.error.issues.map((i) => i.message), 400);
    }
    const { name, description, color } = parsed.data;
    const owner = await resolveDataOwner(userId);

    // Idempotent retry: a collection name is unique per owner (backed by a
    // partial unique index), so re-sending the same POST returns the existing
    // collection instead of creating duplicates.
    const where = { ...owner, name };
    const existing = await db.bookmarkCollection.findFirst({ where });
    if (existing) {
      return NextResponse.json(existing);
    }

    try {
      const collection = await db.bookmarkCollection.create({
        data: { ...owner, name, description, color: color || '#059669' },
      });

      return NextResponse.json(collection, { status: 201 });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const raced = await db.bookmarkCollection.findFirst({ where });
        if (raced) return NextResponse.json(raced);
      }
      throw error;
    }
  } catch (error) {
    log.error('create failed', { error });
    return apiError('Failed to create collection', 500);
  }
}

export async function DELETE(request: NextRequest) {
  // F160: public write without a rate limit
  if (!(await checkRateLimit(`collections-del:${getClientIp(request)}`, { limit: 20, windowMs: 60_000 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) {
    return apiDatabaseUnavailable();
  }
  const userId = await getSessionUserId();
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || id.length > 64) {
      // F185: missing id previously "succeeded"
      return apiError('id is required', 400);
    }

    // B4: ownership check — 404 (not 403) to avoid resource enumeration
    const owner = await resolveDataOwner(userId);
    const existing = await db.bookmarkCollection.findUnique({ where: { id } });
    const owned =
      existing &&
      existing.userId === owner.userId &&
      existing.anonymousId === owner.anonymousId;
    if (!owned) {
      return apiError('Collection not found', 404);
    }

    // Deleting a collection normally lets the FK set bookmark.collectionId to
    // NULL. That collides with the partial unique index when the owner also
    // has an uncollected bookmark for the same ayah, so merge/delete those
    // collisions inside one transaction before removing the collection.
    const inCollection = await db.bookmark.findMany({
      where: { ...owner, collectionId: id },
      select: { id: true, surahNumber: true, ayahNumber: true, note: true },
    });
    const uncollected = await db.bookmark.findMany({
      where: { ...owner, collectionId: null },
      select: { id: true, surahNumber: true, ayahNumber: true, note: true },
    });
    const uncollectedByAyah = new Map(
      uncollected.map((bookmark) => [
        `${bookmark.surahNumber}:${bookmark.ayahNumber}`,
        bookmark,
      ])
    );

    await db.$transaction(async (tx) => {
      for (const bookmark of inCollection) {
        const duplicate = uncollectedByAyah.get(
          `${bookmark.surahNumber}:${bookmark.ayahNumber}`
        );
        if (duplicate) {
          // Keep a note from either row, then drop the collection copy.
          if (bookmark.note && !duplicate.note) {
            await tx.bookmark.update({
              where: { id: duplicate.id },
              data: { note: bookmark.note },
            });
          }
          await tx.bookmark.delete({ where: { id: bookmark.id } });
        } else {
          await tx.bookmark.update({
            where: { id: bookmark.id },
            data: { collectionId: null },
          });
        }
      }
      await tx.bookmarkCollection.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    // F161: DB failures previously reported as success
    log.error('delete failed', { error });
    return apiError('Failed to delete collection', 500);
  }
}
