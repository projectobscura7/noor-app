import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJsonBody } from '@/lib/read-json';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiRateLimited,
  apiUnauthorized,
} from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { isFeatureEnabled } from '@/lib/feature-flags-server';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('reading-plan');

// D6: one row per user; lookups and upserts are fast.
export const maxDuration = 30;

const planSchema = z
  .object({
    planDays: z.number().int().min(1).max(365),
    startedAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    endedAt: z.string().datetime().nullable().optional(),
    completedDays: z.array(z.number().int().min(1).max(365)).max(365),
  })
  .refine((plan) => plan.completedDays.every((day) => day <= plan.planDays), {
    message: 'completedDays must be within planDays',
    path: ['completedDays'],
  });

function serialize(row: {
  planDays: number;
  startedAt: Date;
  updatedAt: Date;
  endedAt: Date | null;
  completedDays: number[];
}) {
  return {
    planDays: row.planDays,
    startedAt: row.startedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    completedDays: [...(row.completedDays ?? [])].sort((a, b) => a - b),
  };
}

/** The signed-in account's reading plan (null when none is stored). */
export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return apiUnauthorized();
  if (!(await isFeatureEnabled('reading_plans'))) {
    return apiError('Reading plans are disabled', 503);
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const row = await db.readingPlan.findUnique({ where: { userId } });
    return NextResponse.json({ plan: row ? serialize(row) : null }, { headers: NO_STORE });
  } catch (error) {
    log.error('read failed', { error });
    return apiError('Failed to load reading plan', 500);
  }
}

/**
 * Upsert the caller's plan. The client merges before sending (union of
 * completed days for the same plan, newest plan wins otherwise), so the
 * server stores the value verbatim.
 */
export async function PUT(request: NextRequest) {
  if (!(await checkRateLimit(`reading-plan:${getClientIp(request)}`, { limit: 60 }))) {
    return apiRateLimited();
  }

  const userId = await getSessionUserId();
  if (!userId) return apiUnauthorized();
  if (!(await isFeatureEnabled('reading_plans'))) {
    return apiError('Reading plans are disabled', 503);
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const parsed = await parseJsonBody(request, planSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const { planDays, startedAt, updatedAt, endedAt, completedDays } = parsed.data;
    const data = {
      planDays,
      startedAt: new Date(startedAt),
      updatedAt: new Date(updatedAt),
      endedAt: endedAt ? new Date(endedAt) : null,
      completedDays: [...new Set(completedDays)].sort((a, b) => a - b),
    };

    const row = await db.readingPlan.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });

    return NextResponse.json({ plan: serialize(row) }, { headers: NO_STORE });
  } catch (error) {
    log.error('write failed', { error });
    return apiError('Failed to save reading plan', 500);
  }
}
