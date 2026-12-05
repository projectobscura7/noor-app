import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiNotFound,
  apiRateLimited,
} from '@/lib/api-response';
import { requireAdmin } from '@/lib/api-helpers';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import {
  collectionNameFields,
  dhikrCollectionSchema,
  toAdminDhikrCollection,
} from '@/lib/dhikr-collection';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';

const log = createLogger('admin/dhikr/collections/[id]');

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);

  if (
    !(await checkRateLimit(`admin:dhikr:collections:put:${getClientIp(request)}`, {
      limit: 20,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }

  try {
    const existing = await db.dhikrCollection.findUnique({ where: { id } });
    if (!existing) return apiNotFound();

    const parsed = await parseJsonBody(request, dhikrCollectionSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const fields = collectionNameFields(parsed.data.name);
    const updated = await db.dhikrCollection.update({
      where: { id },
      data: {
        ...fields,
        description: parsed.data.description ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
      },
      include: { _count: { select: { items: true } } },
    });

    return NextResponse.json(toAdminDhikrCollection(updated), { headers: NO_STORE });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return apiError('A collection with this name already exists', 409);
    }
    log.error('update failed', { error, id });
    return apiError('Failed to update collection', 500);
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

  if (
    !(await checkRateLimit(`admin:dhikr:collections:delete:${getClientIp(request)}`, {
      limit: 20,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }

  try {
    const existing = await db.dhikrCollection.findUnique({ where: { id } });
    if (!existing) return apiNotFound();

    await db.dhikrCollection.delete({ where: { id } });
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('delete failed', { error, id });
    return apiError('Failed to delete collection', 500);
  }
}
