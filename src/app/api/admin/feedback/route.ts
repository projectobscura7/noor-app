import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-helpers';
import { apiDatabaseUnavailable, apiError } from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/feedback');
export const maxDuration = 30;

const STATUSES = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
const TYPES = ['BUG', 'FEATURE', 'RATING', 'GENERAL', 'CONTACT'] as const;

type FeedbackStatus = (typeof STATUSES)[number];
type FeedbackType = (typeof TYPES)[number];

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20));
  const statusRaw = (searchParams.get('status') || '').toUpperCase();
  const status = (STATUSES as readonly string[]).includes(statusRaw)
    ? (statusRaw as FeedbackStatus)
    : null;
  const typeRaw = (searchParams.get('type') || '').toUpperCase();
  const type = (TYPES as readonly string[]).includes(typeRaw) ? (typeRaw as FeedbackType) : null;
  const search = (searchParams.get('search') || '').trim().slice(0, 100);

  const where = {
    ...(status ? { status } : {}),
    ...(type ? { type } : {}),
    ...(search
      ? {
          OR: [
            { title: { contains: search, mode: 'insensitive' as const } },
            { content: { contains: search, mode: 'insensitive' as const } },
            { email: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {}),
  };

  try {
    const skip = (page - 1) * limit;
    const [items, total, grouped] = await Promise.all([
      db.feedback.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ priority: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          type: true,
          title: true,
          content: true,
          email: true,
          url: true,
          rating: true,
          status: true,
          priority: true,
          createdAt: true,
          updatedAt: true,
          user: { select: { id: true, email: true, name: true } },
        },
      }),
      db.feedback.count({ where }),
      db.feedback.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);

    const counts: Record<FeedbackStatus, number> = {
      OPEN: 0,
      IN_PROGRESS: 0,
      RESOLVED: 0,
      CLOSED: 0,
    };
    for (const row of grouped) {
      if (row.status in counts) {
        counts[row.status as FeedbackStatus] = row._count._all;
      }
    }

    return NextResponse.json(
      {
        items,
        pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        counts,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('feedback list failed', { error });
    return apiError('Failed to load feedback', 500);
  }
}
