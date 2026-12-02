import { parseJsonBody } from '@/lib/read-json';
import { requireAdmin } from '@/lib/api-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('admin/app-config');

export const maxDuration = 30;

const CONFIG_TYPES = ['json', 'string', 'number', 'boolean'] as const;

const upsertSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9_.-]+$/, 'key may only contain letters, digits, dot, underscore, dash'),
    value: z.unknown(),
    type: z.enum(CONFIG_TYPES).optional(),
    section: z.string().trim().max(100).optional(),
    isPublic: z.boolean().optional(),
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
    const sectionRaw = searchParams.get('section');
    const section = sectionRaw ? sectionRaw.slice(0, 100) : null;

    const configs = await db.appConfig.findMany({
      where: section ? { section } : {},
      orderBy: { section: 'asc' },
    });

    return NextResponse.json({ configs }, { headers: NO_STORE });
  } catch (error) {
    log.error('app-config fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch config' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:app-config:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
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

    const { key, value, type = 'json', section = 'general', isPublic = false } = parsed.data;

    let parsedValue: Prisma.InputJsonValue = value as Prisma.InputJsonValue;
    if (type === 'number') parsedValue = Number(value);
    else if (type === 'boolean') parsedValue = Boolean(value);
    else if (type === 'json' && typeof value === 'string') {
      try {
        parsedValue = JSON.parse(value) as Prisma.InputJsonValue;
      } catch {
        return NextResponse.json({ error: 'Invalid JSON for type json' }, { status: 400 });
      }
    }

    const config = await db.appConfig.upsert({
      where: { key },
      update: { value: parsedValue, type, section, isPublic },
      create: { key, value: parsedValue, type, section, isPublic },
    });

    log.info('app-config upserted', { key, type, section });
    return NextResponse.json({ config }, { status: 201 });
  } catch (error) {
    log.error('app-config upsert failed', { error });
    return NextResponse.json({ error: 'Failed to create/update config' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:app-config:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');

    if (!key || key.length > 200) {
      return NextResponse.json({ error: 'key is required' }, { status: 400 });
    }

    await db.appConfig.delete({ where: { key } });
    log.info('app-config deleted', { key });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Config not found' }, { status: 404 });
    }
    log.error('app-config delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete config' }, { status: 500 });
  }
}
