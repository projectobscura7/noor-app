import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { apiDatabaseUnavailable, apiError, apiErrorWithDetails, apiNotFound, apiRateLimited } from '@/lib/api-response';
import { requireAdmin } from '@/lib/api-helpers';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { toAdminDhikrItem } from '@/lib/dhikr-admin';
import { dhikrCollectionsExist } from '@/lib/dhikr-collection-server';
import { parseDhikrForm } from '@/lib/dhikr-form';
import {
  deleteDhikrMedia,
  inspectDhikrMediaFile,
  storeDhikrMedia,
} from '@/lib/dhikr-media';
import { buildDhikrSearchText } from '@/lib/dhikr-search';
import { DHIKR_LIMITS } from '@/lib/dhikr-config';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { parseJsonBody } from '@/lib/read-json';
import { storageReady } from '@/lib/storage';

const log = createLogger('admin/dhikr/[id]');

export const runtime = 'nodejs';
export const maxDuration = 60;

const featuredPatchSchema = z
  .object({
    featured: z.boolean().optional(),
    featuredOrder: z
      .number()
      .int()
      .min(0)
      .max(DHIKR_LIMITS.sortOrder)
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.featured !== undefined || data.featuredOrder !== undefined,
    { message: 'Nothing to update' }
  );

const collectionInclude = {
  collections: {
    select: { id: true, name: true },
    orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
  },
};

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:dhikr:put:${ip}`, { limit: 20, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const existing = await db.dhikrContent.findUnique({ where: { id } });
    if (!existing) return apiNotFound();

    const formData = await request.formData();
    const parsed = parseDhikrForm(formData, existing.type, false);
    if (parsed.error || !parsed.values) return apiError(parsed.error ?? 'Invalid content', 400);
    if (!(await dhikrCollectionsExist(parsed.collectionIds))) {
      return apiError('Invalid collection', 400);
    }

    let stored: Awaited<ReturnType<typeof storeDhikrMedia>> | null = null;
    if (existing.type !== 'text' && parsed.file) {
      if (!storageReady()) return apiError('Media storage is not configured', 503);
      try {
        inspectDhikrMediaFile(existing.type, parsed.file);
      } catch (error) {
        return apiError(error instanceof Error ? error.message : 'Invalid media file', 400);
      }
      try {
        stored = await storeDhikrMedia(existing.type, parsed.file);
      } catch (error) {
        log.error('storage failed', { error, id });
        return apiError('Upload failed', 500);
      }
    }

    const values = parsed.values;
    try {
      const updated = await db.dhikrContent.update({
        where: { id },
        data: {
          ...values,
          searchText: buildDhikrSearchText(values),
          ...(stored
            ? {
                mediaKey: stored.mediaKey ?? null,
                mediaUrl: stored.mediaUrl ?? null,
                mimeType: stored.mimeType,
                mediaSize: stored.mediaSize,
              }
            : {}),
          ...(parsed.collectionIds !== undefined
            ? {
                collections: {
                  set: parsed.collectionIds.map((id) => ({ id })),
                },
              }
            : {}),
        },
        include: {
          collections: {
            select: { id: true, name: true },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
          },
        },
      });

      if (stored) {
        await deleteDhikrMedia({
          mediaKey: existing.mediaKey,
          mediaUrl: existing.mediaUrl,
        });
      }

      return NextResponse.json(toAdminDhikrItem(updated), { headers: NO_STORE });
    } catch (error) {
      if (stored) await deleteDhikrMedia(stored);
      log.error('update failed', { error, id });
      return apiError('Failed to save Dhikr content', 500);
    }
  } catch (error) {
    log.error('request failed', { error });
    return apiError('Invalid request', 400);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  const { id } = await params;
  if (!id || id.length > 64) return apiError('Invalid id', 400);

  if (
    !(await checkRateLimit(`admin:dhikr:patch:${getClientIp(request)}`, {
      limit: 30,
      windowMs: 60_000,
    }))
  ) {
    return apiRateLimited();
  }

  try {
    const existing = await db.dhikrContent.findUnique({ where: { id } });
    if (!existing) return apiNotFound();

    const parsed = await parseJsonBody(request, featuredPatchSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const featured = parsed.data.featured ?? existing.featured;
    const featuredOrder = !featured
      ? null
      : parsed.data.featuredOrder !== undefined
        ? parsed.data.featuredOrder
        : existing.featuredOrder;

    const updated = await db.dhikrContent.update({
      where: { id },
      data: { featured, featuredOrder },
      include: collectionInclude,
    });

    return NextResponse.json(toAdminDhikrItem(updated), { headers: NO_STORE });
  } catch (error) {
    log.error('patch failed', { error, id });
    return apiError('Failed to update featured state', 500);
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

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:dhikr:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const existing = await db.dhikrContent.findUnique({ where: { id } });
    if (!existing) return apiNotFound();

    await db.dhikrContent.delete({ where: { id } });
    await deleteDhikrMedia({
      mediaKey: existing.mediaKey,
      mediaUrl: existing.mediaUrl,
    });

    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('delete failed', { error, id });
    return apiError('Failed to delete Dhikr content', 500);
  }
}
