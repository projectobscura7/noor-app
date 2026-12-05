import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiNotFound,
  apiRateLimited,
} from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';

const log = createLogger('dhikr/favorites');

export const runtime = 'nodejs';
export const maxDuration = 30;

const CONTENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const contentSchema = z.object({
  contentId: z.string().regex(CONTENT_ID_RE, 'Invalid contentId'),
});

/** GET /api/dhikr/favorites — owner-scoped favorite content ids. */
export async function GET() {
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const items = await db.dhikrFavorite.findMany({
      where: { ...owner, content: { published: true } },
      select: { contentId: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return NextResponse.json({ items }, { headers: NO_STORE });
  } catch (error) {
    log.error('list failed', { error });
    return apiError('Failed to load favorites', 500);
  }
}

/** POST /api/dhikr/favorites — idempotent add. */
export async function POST(request: NextRequest) {
  if (
    !(await checkRateLimit(`dhikr-favorites:${getClientIp(request)}`, {
      limit: 60,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const userId = await getSessionUserId();
  try {
    const parsed = await parseJsonBody(request, contentSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const { contentId } = parsed.data;
    const content = await db.dhikrContent.findFirst({
      where: { id: contentId, published: true },
      select: { id: true },
    });
    if (!content) return apiNotFound('Content not found');

    const owner = await resolveDataOwner(userId);
    const where = owner.userId
      ? { contentId_userId: { contentId, userId: owner.userId } }
      : { contentId_anonymousId: { contentId, anonymousId: owner.anonymousId! } };

    const item = await db.dhikrFavorite.upsert({
      where,
      create: { ...owner, contentId },
      update: {},
      select: { contentId: true, createdAt: true },
    });

    return NextResponse.json(item, { headers: NO_STORE });
  } catch (error) {
    log.error('create failed', { error });
    return apiError('Failed to save favorite', 500);
  }
}

/** DELETE /api/dhikr/favorites?contentId= — idempotent remove. */
export async function DELETE(request: NextRequest) {
  if (
    !(await checkRateLimit(`dhikr-favorites-del:${getClientIp(request)}`, {
      limit: 60,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const userId = await getSessionUserId();
  try {
    const { searchParams } = new URL(request.url);
    const contentId = searchParams.get('contentId') ?? '';
    if (!CONTENT_ID_RE.test(contentId)) {
      return apiError('Invalid contentId', 400);
    }

    const owner = await resolveDataOwner(userId);
    await db.dhikrFavorite.deleteMany({ where: { ...owner, contentId } });
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('delete failed', { error });
    return apiError('Failed to remove favorite', 500);
  }
}
