import { NextResponse } from 'next/server';
import { apiDatabaseUnavailable, apiError, apiRateLimited } from '@/lib/api-response';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { getAnonymousId } from '@/lib/anon-id';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { resolveClaimedNote } from '@/lib/quran-sync';

const log = createLogger('claim');

// A device with a long anonymous history can move a few thousand rows.
export const maxDuration = 30;

interface ClaimCounts {
  collections: number;
  bookmarks: number;
  progress: number;
  prayerLogs: number;
  dhikrSessions: number;
  dhikrFavorites: number;
  dhikrProgress: number;
  lastRead: number;
}

function emptyCounts(): ClaimCounts {
  return {
    collections: 0,
    bookmarks: 0,
    progress: 0,
    prayerLogs: 0,
    dhikrSessions: 0,
    dhikrFavorites: 0,
    dhikrProgress: 0,
    lastRead: 0,
  };
}

function bookmarkKey(bookmark: {
  surahNumber: number;
  ayahNumber: number;
  collectionId?: string | null;
}): string {
  return `${bookmark.surahNumber}:${bookmark.ayahNumber}:${bookmark.collectionId ?? ''}`;
}

/**
 * POST /api/claim — move this device's anonymous rows onto the signed-in
 * account.
 *
 * The anonymous id comes exclusively from the HMAC-signed `noor_anon` cookie,
 * never from the body. The operation is transactional and idempotent:
 *
 * - collections are matched by trimmed name; a matching account collection is
 *   reused and the anonymous one is deleted after its bookmarks move;
 * - bookmarks matching an existing account row are merged (the account gains
 *   the note only when it had none) and the duplicate is deleted;
 * - per-verse progress keeps the newest `readAt`; prayer logs keep the newer
 *   `updatedAt`; dhikr duplicates are matched by `clientId`;
 * - the resume position is moved only when it is newer than the account's.
 *
 * Repeat calls (or a browser with no anonymous cookie) return zero counts.
 */
export async function POST() {
  const userId = await getSessionUserId();
  if (!userId) {
    return apiError('Authentication required', 401);
  }
  if (
    !(await checkRateLimit(`claim:${userId}`, { limit: 5, windowMs: 60 * 60 * 1000 }))
  ) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) {
    return apiDatabaseUnavailable();
  }

  const anonymousId = await getAnonymousId();
  const claimed = emptyCounts();
  if (!anonymousId) {
    return NextResponse.json({ success: true, claimed }, { headers: NO_STORE });
  }

  try {
    await db.$transaction(
      async (tx) => {
        // 1. Collections: reuse an account collection with the same name, or
        //    re-own the anonymous one. Bookmarks are remapped below.
        const [anonCollections, userCollections] = await Promise.all([
          tx.bookmarkCollection.findMany({ where: { anonymousId } }),
          tx.bookmarkCollection.findMany({ where: { userId } }),
        ]);
        const userCollectionByName = new Map(
          userCollections.map((collection) => [collection.name.trim(), collection])
        );
        const collectionIdMap = new Map<string, string>();
        const mergedCollectionIds: string[] = [];

        for (const collection of anonCollections) {
          const existing = userCollectionByName.get(collection.name.trim());
          if (existing) {
            collectionIdMap.set(collection.id, existing.id);
            mergedCollectionIds.push(collection.id);
          } else {
            await tx.bookmarkCollection.update({
              where: { id: collection.id },
              data: { userId, anonymousId: null },
            });
            collectionIdMap.set(collection.id, collection.id);
            userCollectionByName.set(collection.name.trim(), {
              ...collection,
              userId,
              anonymousId: null,
            });
          }
          claimed.collections++;
        }

        // 2. Bookmarks: move each row to its mapped collection; merge into an
        //    existing account row when the natural key already exists.
        const [anonBookmarks, userBookmarks] = await Promise.all([
          tx.bookmark.findMany({ where: { anonymousId } }),
          tx.bookmark.findMany({ where: { userId } }),
        ]);
        const userBookmarkByKey = new Map(
          userBookmarks.map((bookmark) => [bookmarkKey(bookmark), bookmark])
        );

        for (const bookmark of anonBookmarks) {
          const collectionId = bookmark.collectionId
            ? collectionIdMap.get(bookmark.collectionId) ?? null
            : null;
          const key = bookmarkKey({ ...bookmark, collectionId });
          const existing = userBookmarkByKey.get(key);

          if (existing) {
            const note = resolveClaimedNote(existing, bookmark);
            if ((note ?? '') !== (existing.note ?? '')) {
              await tx.bookmark.update({
                where: { id: existing.id },
                data: { note },
              });
            }
            await tx.bookmark.delete({ where: { id: bookmark.id } });
          } else {
            await tx.bookmark.update({
              where: { id: bookmark.id },
              data: { userId, anonymousId: null, collectionId },
            });
            userBookmarkByKey.set(key, {
              ...bookmark,
              userId,
              anonymousId: null,
              collectionId,
            });
            claimed.bookmarks++;
          }
        }

        // The bookmarks that referenced a merged collection have moved, so
        // the empty anonymous container can go.
        for (const id of mergedCollectionIds) {
          await tx.bookmarkCollection.delete({ where: { id } });
        }

        // 3. Reading progress: keep the newest readAt per verse.
        const [anonProgress, userProgress] = await Promise.all([
          tx.readingProgress.findMany({ where: { anonymousId } }),
          tx.readingProgress.findMany({ where: { userId } }),
        ]);
        const userProgressByKey = new Map(
          userProgress.map((row) => [`${row.surahNumber}:${row.ayahNumber}`, row])
        );

        for (const row of anonProgress) {
          const key = `${row.surahNumber}:${row.ayahNumber}`;
          const existing = userProgressByKey.get(key);
          if (existing) {
            if (row.readAt > existing.readAt) {
              await tx.readingProgress.update({
                where: { id: existing.id },
                data: { readAt: row.readAt },
              });
            }
            await tx.readingProgress.delete({ where: { id: row.id } });
          } else {
            await tx.readingProgress.update({
              where: { id: row.id },
              data: { userId, anonymousId: null },
            });
            claimed.progress++;
          }
        }

        // 4. Prayer logs: the newer entry wins on a date collision.
        const [anonPrayerLogs, userPrayerLogs] = await Promise.all([
          tx.prayerLog.findMany({ where: { anonymousId } }),
          tx.prayerLog.findMany({ where: { userId } }),
        ]);
        const userPrayerByDate = new Map(
          userPrayerLogs.map((row) => [row.date, row])
        );

        for (const row of anonPrayerLogs) {
          const existing = userPrayerByDate.get(row.date);
          if (existing) {
            if (row.updatedAt > existing.updatedAt) {
              await tx.prayerLog.update({
                where: { id: existing.id },
                data: {
                  fajr: row.fajr,
                  dhuhr: row.dhuhr,
                  asr: row.asr,
                  maghrib: row.maghrib,
                  isha: row.isha,
                  sunnah: row.sunnah,
                  quranPages: row.quranPages,
                  notes: row.notes,
                },
              });
            }
            await tx.prayerLog.delete({ where: { id: row.id } });
          } else {
            await tx.prayerLog.update({
              where: { id: row.id },
              data: { userId, anonymousId: null },
            });
            claimed.prayerLogs++;
          }
        }

        // 5. Dhikr sessions: additive except for a retried clientId the
        //    account already owns.
        const anonSessions = await tx.dhikrSession.findMany({ where: { anonymousId } });
        const clientIds = anonSessions.flatMap((session) =>
          session.clientId ? [session.clientId] : []
        );
        const userSessions = clientIds.length
          ? await tx.dhikrSession.findMany({
              where: { userId, clientId: { in: clientIds } },
            })
          : [];
        const ownedClientIds = new Set(userSessions.map((session) => session.clientId));

        for (const session of anonSessions) {
          if (session.clientId && ownedClientIds.has(session.clientId)) {
            await tx.dhikrSession.delete({ where: { id: session.id } });
          } else {
            await tx.dhikrSession.update({
              where: { id: session.id },
              data: { userId, anonymousId: null },
            });
            claimed.dhikrSessions++;
          }
        }

        // 6. Dhikr favorites: union by content; an account duplicate wins.
        const [anonFavorites, userFavorites] = await Promise.all([
          tx.dhikrFavorite.findMany({ where: { anonymousId } }),
          tx.dhikrFavorite.findMany({ where: { userId } }),
        ]);
        const userFavoriteContentIds = new Set(
          userFavorites.map((favorite) => favorite.contentId)
        );

        for (const favorite of anonFavorites) {
          if (userFavoriteContentIds.has(favorite.contentId)) {
            await tx.dhikrFavorite.delete({ where: { id: favorite.id } });
          } else {
            await tx.dhikrFavorite.update({
              where: { id: favorite.id },
              data: { userId, anonymousId: null },
            });
            userFavoriteContentIds.add(favorite.contentId);
            claimed.dhikrFavorites++;
          }
        }

        // 7. Dhikr progress: the newer position wins per content.
        const [anonDhikrProgress, userDhikrProgress] = await Promise.all([
          tx.dhikrProgress.findMany({ where: { anonymousId } }),
          tx.dhikrProgress.findMany({ where: { userId } }),
        ]);
        const userProgressByContent = new Map(
          userDhikrProgress.map((row) => [row.contentId, row])
        );

        for (const row of anonDhikrProgress) {
          const existing = userProgressByContent.get(row.contentId);
          if (existing) {
            if (row.updatedAt > existing.updatedAt) {
              await tx.dhikrProgress.update({
                where: { id: existing.id },
                data: {
                  positionSec: row.positionSec,
                  durationSec: row.durationSec,
                },
              });
            }
            await tx.dhikrProgress.delete({ where: { id: row.id } });
          } else {
            await tx.dhikrProgress.update({
              where: { id: row.id },
              data: { userId, anonymousId: null },
            });
            userProgressByContent.set(row.contentId, {
              ...row,
              userId,
              anonymousId: null,
            });
            claimed.dhikrProgress++;
          }
        }

        // 8. Resume position: move the row only when the account has none, or
        //    overwrite when the device copy is newer.
        const anonLastRead = await tx.lastRead.findFirst({ where: { anonymousId } });
        if (anonLastRead) {
          const userLastRead = await tx.lastRead.findUnique({ where: { userId } });
          if (!userLastRead) {
            await tx.lastRead.update({
              where: { id: anonLastRead.id },
              data: { id: `user-${userId}`, userId, anonymousId: null },
            });
          } else {
            if (anonLastRead.updatedAt > userLastRead.updatedAt) {
              await tx.lastRead.update({
                where: { id: userLastRead.id },
                data: {
                  surahNumber: anonLastRead.surahNumber,
                  ayahNumber: anonLastRead.ayahNumber,
                },
              });
            }
            await tx.lastRead.delete({ where: { id: anonLastRead.id } });
          }
          claimed.lastRead = 1;
        }
      },
      { maxWait: 5_000, timeout: 20_000 }
    );

    return NextResponse.json({ success: true, claimed }, { headers: NO_STORE });
  } catch (error) {
    log.error('claim failed', { error });
    return apiError('Failed to claim anonymous data', 500);
  }
}
