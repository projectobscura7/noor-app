import { parseJsonBody } from '@/lib/read-json';
import { requireAdmin } from '@/lib/api-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { apiDatabaseUnavailable, apiError, apiErrorWithDetails, apiRateLimited } from '@/lib/api-response';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { kvDelete } from '@/lib/kv';
import { RECITERS_PUBLIC_CACHE_KEY } from '@/lib/cache-keys';
import { validateSurahUrlTemplate } from '@/lib/surah-audio-url';

const log = createLogger('admin/reciters');

export const maxDuration = 30;

const upsertSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[a-z.]+$/, 'id must be lowercase with dots (e.g., ar.alafasy)'),
    name: z.string().trim().min(1).max(150),
    nameArabic: z.string().trim().min(1).max(150),
    style: z.string().trim().min(1).max(100),
    quality: z.array(z.number().int().positive().max(320)).max(10).optional(),
    folder: z.string().trim().max(200).nullable().optional(),
    surahUrl: z
      .string()
      .trim()
      .max(2000)
      .nullable()
      .optional()
      .refine(
        (value) =>
          value == null || value === '' || validateSurahUrlTemplate(value).valid,
        {
          message:
            'surahUrl must be an https URL with exactly one {surah} placeholder on an allowed audio host',
        }
      ),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(-10_000).max(10_000).optional(),
  })
  .strict();

async function checkDb() {
  if (!(await isDbAvailable())) {
    return apiDatabaseUnavailable();
  }
  return null;
}

function requireAuth(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return null;
}

export async function GET(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const { searchParams } = new URL(request.url);
    const includeInactive = searchParams.get('all') === 'true';

    const reciters = await db.reciter.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    return NextResponse.json({ reciters }, { headers: NO_STORE });
  } catch (error) {
    log.error('reciters fetch failed', { error });
    return apiError('Failed to fetch reciters', 500);
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:reciters:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const parsed = await parseJsonBody(request, upsertSchema);
    if (!parsed.success) {
      return apiErrorWithDetails('Invalid request', parsed.error.issues.map((i) => i.message), 400);
    }
    const {
      id,
      name,
      nameArabic,
      style,
      quality = [64, 128],
      folder,
      surahUrl,
      isActive = true,
      sortOrder = 0,
    } = parsed.data;

    const reciter = await db.reciter.upsert({
      where: { id },
      update: {
        name,
        nameArabic,
        style,
        quality,
        folder: folder ?? null,
        surahUrl: surahUrl || null,
        isActive,
        sortOrder,
      },
      create: {
        id,
        name,
        nameArabic,
        style,
        quality,
        folder: folder ?? null,
        surahUrl: surahUrl || null,
        isActive,
        sortOrder,
      },
    });

    await kvDelete([RECITERS_PUBLIC_CACHE_KEY]);

    log.info('reciter upserted', { id });
    return NextResponse.json({ reciter }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return apiError('Reciter with this id already exists', 409);
    }
    log.error('reciter upsert failed', { error });
    return apiError('Failed to create/update reciter', 500);
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:reciters:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id || id.length > 100) {
    return apiError('id is required', 400);
  }

  try {
    await db.reciter.delete({ where: { id } });
    await kvDelete([RECITERS_PUBLIC_CACHE_KEY]);
    log.info('reciter deleted', { id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return apiError('Reciter not found', 404);
    }
    log.error('reciter delete failed', { error });
    return apiError('Failed to delete reciter', 500);
  }
}
