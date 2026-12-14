/**
 * Account data export (GDPR-style portability).
 *
 * Returns everything tied to the signed-in account as a downloadable JSON
 * file: profile fields, bookmarks and collections, reading history and
 * progress, prayer logs, dhikr sessions/favorites/progress, the reading plan
 * and the user's own feedback submissions.
 *
 * Secrets never leave the server: password hash, 2FA secret, provider account
 * id, session rows and push subscription endpoints/keys are deliberately
 * excluded. The response is `no-store` and the per-user limit is low because
 * the export reads every user-owned row.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb, isDbAvailable } from '@/lib/db';
import { apiError, apiRateLimited, apiUnauthorized } from '@/lib/api-response';
import { checkRateLimit } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('auth/user/export');
export const maxDuration = 30;

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {
      return apiUnauthorized();
    }

    if (!(await checkRateLimit(`user:export:${userId}`, { limit: 3, windowMs: 3600_000 }))) {
      return apiRateLimited();
    }

    if (!(await isDbAvailable())) {
      return apiError('Database unavailable', 503);
    }

    const db = getDb();
    const [
      user,
      bookmarks,
      collections,
      readingProgress,
      lastRead,
      prayerLogs,
      dhikrSessions,
      dhikrFavorites,
      dhikrProgress,
      readingPlan,
      feedback,
    ] = await Promise.all([
      db.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          name: true,
          image: true,
          emailVerified: true,
          provider: true,
          preferences: true,
          twoFactorEnabled: true,
          rememberMe: true,
          createdAt: true,
          updatedAt: true,
          lastLoginAt: true,
        },
      }),
      db.bookmark.findMany({
        where: { userId },
        select: {
          id: true,
          surahNumber: true,
          ayahNumber: true,
          collectionId: true,
          note: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      db.bookmarkCollection.findMany({
        where: { userId },
        select: {
          id: true,
          name: true,
          description: true,
          color: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      db.readingProgress.findMany({
        where: { userId },
        select: { surahNumber: true, ayahNumber: true, readAt: true },
        orderBy: [{ surahNumber: 'asc' }, { ayahNumber: 'asc' }],
      }),
      db.lastRead.findFirst({
        where: { userId },
        select: { surahNumber: true, ayahNumber: true, updatedAt: true },
      }),
      db.prayerLog.findMany({
        where: { userId },
        select: {
          date: true,
          fajr: true,
          dhuhr: true,
          asr: true,
          maghrib: true,
          isha: true,
          sunnah: true,
          quranPages: true,
          notes: true,
          updatedAt: true,
        },
        orderBy: { date: 'asc' },
      }),
      db.dhikrSession.findMany({
        where: { userId },
        select: {
          clientId: true,
          type: true,
          count: true,
          target: true,
          date: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      db.dhikrFavorite.findMany({
        where: { userId },
        select: { contentId: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      db.dhikrProgress.findMany({
        where: { userId },
        select: { contentId: true, positionSec: true, durationSec: true, updatedAt: true },
        orderBy: { updatedAt: 'asc' },
      }),
      db.readingPlan.findUnique({
        where: { userId },
        select: {
          planDays: true,
          startedAt: true,
          endedAt: true,
          completedDays: true,
          updatedAt: true,
          createdAt: true,
        },
      }),
      db.feedback.findMany({
        where: { userId },
        select: {
          id: true,
          type: true,
          title: true,
          content: true,
          rating: true,
          status: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    if (!user) {
      return apiError('User not found', 404);
    }

    const exportedAt = new Date().toISOString();
    const payload = {
      formatVersion: 1,
      exportedAt,
      account: user,
      data: {
        bookmarks,
        collections,
        readingProgress,
        lastRead,
        prayerLogs,
        dhikrSessions,
        dhikrFavorites,
        dhikrProgress,
        readingPlan,
        feedback,
      },
      counts: {
        bookmarks: bookmarks.length,
        collections: collections.length,
        readingProgress: readingProgress.length,
        prayerLogs: prayerLogs.length,
        dhikrSessions: dhikrSessions.length,
        dhikrFavorites: dhikrFavorites.length,
        dhikrProgress: dhikrProgress.length,
        feedback: feedback.length,
      },
    };

    const filename = `noor-data-export-${exportedAt.slice(0, 10)}.json`;
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    log.error('user export failed', { error: err });
    return apiError('Failed to export account data', 500);
  }
}
