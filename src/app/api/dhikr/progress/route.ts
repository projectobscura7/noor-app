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
import { DHIKR_PROGRESS_LIMITS } from '@/lib/dhikr-config';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';

const log = createLogger('dhikr/progress');

export const runtime = 'nodejs';
export const maxDuration = 30;

const CONTENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const progressSchema = z.object({
  contentId: z.string().regex(CONTENT_ID_RE, 'Invalid contentId'),
  positionSec: z.coerce
    .number()
    .int()
    .min(0)
    .max(DHIKR_PROGRESS_LIMITS.maxPositionSec),
  durationSec: z.coerce
    .number()
    .int()
    .min(0)
    .max(DHIKR_PROGRESS_LIMITS.maxDurationSec),
});

/** GET /api/dhikr/progress — owner-scoped resume positions. */
export async function GET() {
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const items = await db.dhikrProgress.findMany({
      where: { ...owner, content: { published: true } },
      select: {
        contentId: true,
        positionSec: true,
        durationSec: true,
        updatedAt: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    return NextResponse.json({ items }, { headers: NO_STORE });
  } catch (error) {
    log.error('list failed', { error });
    return apiError('Failed to load progress', 500);
  }
}

/** POST /api/dhikr/progress — idempotent upsert of a resume position. */
export async function POST(request: NextRequest) {
  if (
    !(await checkRateLimit(`dhikr-progress:${getClientIp(request)}`, {
      limit: 60,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const userId = await getSessionUserId();
  try {
    const parsed = await parseJsonBody(request, progressSchema);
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

    const durationSec = parsed.data.durationSec;
    const positionSec =
      durationSec > 0
        ? Math.min(parsed.data.positionSec, durationSec)
        : parsed.data.positionSec;

    const owner = await resolveDataOwner(userId);
    const where = owner.userId
      ? { contentId_userId: { contentId, userId: owner.userId } }
      : { contentId_anonymousId: { contentId, anonymousId: owner.anonymousId! } };

    await db.dhikrProgress.upsert({
      where,
      create: { ...owner, contentId, positionSec, durationSec },
      update: { positionSec, durationSec },
    });

    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('write failed', { error });
    return apiError('Failed to save progress', 500);
  }
}

/** DELETE /api/dhikr/progress?contentId= — clear a saved position. */
export async function DELETE(request: NextRequest) {
  if (
    !(await checkRateLimit(`dhikr-progress-del:${getClientIp(request)}`, {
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
    await db.dhikrProgress.deleteMany({ where: { ...owner, contentId } });
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('delete failed', { error });
    return apiError('Failed to clear progress', 500);
  }
}
