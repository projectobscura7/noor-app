import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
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
import { DHIKR_COLLECTION_LIMITS } from '@/lib/dhikr-config';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';

const log = createLogger('admin/dhikr/collections');

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const rows = await db.dhikrCollection.findMany({
      include: { _count: { select: { items: true } } },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      take: DHIKR_COLLECTION_LIMITS.listMax,
    });
    return NextResponse.json(
      { items: rows.map(toAdminDhikrCollection) },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('list failed', { error });
    return apiError('Failed to load collections', 500);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  if (
    !(await checkRateLimit(`admin:dhikr:collections:post:${getClientIp(request)}`, {
      limit: 20,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }

  try {
    const parsed = await parseJsonBody(request, dhikrCollectionSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const fields = collectionNameFields(parsed.data.name);
    const created = await db.dhikrCollection.create({
      data: {
        ...fields,
        description: parsed.data.description ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
      },
      include: { _count: { select: { items: true } } },
    });

    return NextResponse.json(toAdminDhikrCollection(created), { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      return apiError('A collection with this name already exists', 409);
    }
    log.error('create failed', { error });
    return apiError('Failed to create collection', 500);
  }
}
