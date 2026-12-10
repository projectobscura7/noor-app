import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-helpers';
import { apiDatabaseUnavailable, apiError, apiRateLimited } from '@/lib/api-response';
import { toCsv } from '@/lib/csv';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/export');

// D6: a bounded users export fits in 60s.
export const maxDuration = 60;

/** Safety cap so a runaway table cannot exhaust memory. */
const MAX_ROWS = 10_000;

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await checkRateLimit(`admin-export:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type') || 'users';
  if (type !== 'users') {
    return apiError('Unknown export type', 400);
  }

  try {
    const users = await db.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: MAX_ROWS,
      select: {
        id: true,
        email: true,
        name: true,
        provider: true,
        emailVerified: true,
        createdAt: true,
        lastLoginAt: true,
        _count: {
          select: {
            bookmarks: true,
            prayerLogs: true,
            dhikrSessions: true,
            blogPosts: true,
          },
        },
      },
    });

    const csv = toCsv([
      [
        'id',
        'email',
        'name',
        'provider',
        'email_verified',
        'created_at',
        'last_login_at',
        'bookmarks',
        'prayer_logs',
        'dhikr_sessions',
        'blog_posts',
      ],
      ...users.map((user) => [
        user.id,
        user.email,
        user.name,
        user.provider,
        user.emailVerified?.toISOString() ?? '',
        user.createdAt.toISOString(),
        user.lastLoginAt?.toISOString() ?? '',
        user._count.bookmarks,
        user._count.prayerLogs,
        user._count.dhikrSessions,
        user._count.blogPosts,
      ]),
    ]);

    const date = new Date().toISOString().slice(0, 10);
    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="noor-users-${date}.csv"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    log.error('users export failed', { error });
    return apiError('Failed to build export', 500);
  }
}
