import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/api-helpers';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiNotFound,
  apiRateLimited,
} from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/feedback/[id]');
export const maxDuration = 30;

const patchSchema = z
  .object({
    status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
    priority: z.number().int().min(0).max(5).optional(),
  })
  .strict()
  .refine((value) => value.status !== undefined || value.priority !== undefined, {
    message: 'Nothing to update',
  });

const itemSelect = {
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
} as const;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);

  if (!(await checkRateLimit(`admin:feedback:patch:${getClientIp(request)}`, { limit: 60, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const parsed = await parseJsonBody(request, patchSchema);
  if (!parsed.success) {
    return apiErrorWithDetails(
      'Invalid request',
      parsed.error.issues.map((issue) => issue.message),
      400
    );
  }

  try {
    const existing = await db.feedback.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return apiNotFound();

    const item = await db.feedback.update({
      where: { id },
      data: parsed.data,
      select: itemSelect,
    });
    return NextResponse.json({ item }, { headers: NO_STORE });
  } catch (error) {
    log.error('feedback update failed', { error, id });
    return apiError('Failed to update feedback', 500);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);

  if (!(await checkRateLimit(`admin:feedback:delete:${getClientIp(request)}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const existing = await db.feedback.findUnique({ where: { id }, select: { id: true } });
    if (!existing) return apiNotFound();

    await db.feedback.delete({ where: { id } });
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('feedback delete failed', { error, id });
    return apiError('Failed to delete feedback', 500);
  }
}
