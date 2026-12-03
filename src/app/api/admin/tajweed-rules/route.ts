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

const log = createLogger('admin/tajweed-rules');

export const maxDuration = 30;

const upsertSchema = z
  .object({
    id: z.string().trim().regex(/^p\d{1,4}$/, 'id must match pattern p<number> (e.g., p1, p2)'),
    label: z.string().trim().min(1).max(100),
    labelAr: z.string().trim().min(1).max(100),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be a hex color code (e.g., #5B9BD5)'),
    description: z.string().trim().min(1).max(2000),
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

    const rules = await db.tajweedRule.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    return NextResponse.json({ rules }, { headers: NO_STORE });
  } catch (error) {
    log.error('tajweed rules fetch failed', { error });
    return apiError('Failed to fetch tajweed rules', 500);
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:tajweed:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  try {
    const parsed = await parseJsonBody(request, upsertSchema);
    if (!parsed.success) {
      return apiErrorWithDetails('Invalid request', parsed.error.issues.map((i) => i.message), 400);
    }
    const { id, label, labelAr, color, description, isActive = true, sortOrder = 0 } = parsed.data;

    const rule = await db.tajweedRule.upsert({
      where: { id },
      update: { label, labelAr, color, description, isActive, sortOrder },
      create: { id, label, labelAr, color, description, isActive, sortOrder },
    });

    await kvDelete(['tajweed-rules:public']);

    log.info('tajweed rule upserted', { id });
    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return apiError('Tajweed rule with this id already exists', 409);
    }
    log.error('tajweed rule upsert failed', { error });
    return apiError('Failed to create/update tajweed rule', 500);
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:tajweed:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id || id.length > 10) {
    return apiError('id is required', 400);
  }

  try {
    await db.tajweedRule.delete({ where: { id } });
    await kvDelete(['tajweed-rules:public']);
    log.info('tajweed rule deleted', { id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return apiError('Tajweed rule not found', 404);
    }
    log.error('tajweed rule delete failed', { error });
    return apiError('Failed to delete tajweed rule', 500);
  }
}
