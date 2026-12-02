import { parseJsonBody } from '@/lib/read-json';
import { requireAdmin } from '@/lib/api-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { kvDelete } from '@/lib/kv';

const log = createLogger('admin/prayer-methods');

export const maxDuration = 30;

const upsertSchema = z
  .object({
    id: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9_]+$/, 'id must be lowercase alphanumeric with underscores'),
    name: z.string().trim().min(1).max(100),
    displayName: z.string().trim().min(1).max(150),
    params: z.record(z.string(), z.unknown()).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(-10_000).max(10_000).optional(),
  })
  .strict();

async function checkDb() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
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

    const methods = await db.prayerMethod.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    return NextResponse.json({ methods }, { headers: NO_STORE });
  } catch (error) {
    log.error('prayer-methods fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch prayer methods' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:prayer-methods:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = await parseJsonBody(request, upsertSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { id, name, displayName, params, isActive = true, sortOrder = 0 } = parsed.data;

    const method = await db.prayerMethod.upsert({
      where: { id },
      update: {
        name,
        displayName,
        params: params as Prisma.InputJsonValue | undefined,
        isActive,
        sortOrder,
      },
      create: {
        id,
        name,
        displayName,
        params: (params ?? {}) as Prisma.InputJsonValue,
        isActive,
        sortOrder,
      },
    });

    await kvDelete(['prayer-methods:public:v2']);

    log.info('prayer method upserted', { id });
    return NextResponse.json({ method }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Prayer method with this id already exists' }, { status: 409 });
    }
    log.error('prayer method upsert failed', { error });
    return NextResponse.json({ error: 'Failed to create/update prayer method' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:prayer-methods:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id || id.length > 64) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  try {
    await db.prayerMethod.delete({ where: { id } });
    await kvDelete(['prayer-methods:public:v2']);
    log.info('prayer method deleted', { id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Prayer method not found' }, { status: 404 });
    }
    log.error('prayer method delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete prayer method' }, { status: 500 });
  }
}