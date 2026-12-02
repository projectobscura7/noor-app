import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-helpers';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import { kvDelete } from '@/lib/kv';
import { readJsonBody } from '@/lib/read-json';

const log = createLogger('admin/islamic-events');

export const maxDuration = 30;

const EVENT_TYPES = ['eid', 'holy', 'notable', 'fasting'] as const;

const upsertSchema = z
  .object({
    hijriMonth: z.number().int().min(1).max(12),
    hijriDay: z.number().int().min(1).max(30),
    name: z.string().trim().min(1).max(150),
    nameAr: z.string().trim().max(150).nullable().optional(),
    type: z.enum(EVENT_TYPES),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'color must be a hex color code (e.g., #5B9BD5)'),
    description: z.string().trim().min(1).max(2000),
    isActive: z.boolean().optional(),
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

    const events = await db.islamicEvent.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ hijriMonth: 'asc' }, { hijriDay: 'asc' }],
    });

    return NextResponse.json({ events }, { headers: NO_STORE });
  } catch (error) {
    log.error('islamic events fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch islamic events' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:islamic-events:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const body = await readJsonBody<Record<string, unknown>>(request);
    if (!body.ok) return body.response;
    const raw = body.data;
    // Accept numeric strings from form inputs without loosening the schema.
    const normalized = {
      ...raw,
      hijriMonth: typeof raw?.hijriMonth === 'string' ? Number(raw.hijriMonth) : raw?.hijriMonth,
      hijriDay: typeof raw?.hijriDay === 'string' ? Number(raw.hijriDay) : raw?.hijriDay,
    };

    const parsed = upsertSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { hijriMonth, hijriDay, name, nameAr, type, color, description, isActive = true } = parsed.data;
    const id = `event-${hijriMonth}-${hijriDay}`;

    const event = await db.islamicEvent.upsert({
      where: { id },
      update: { hijriMonth, hijriDay, name, nameAr: nameAr ?? null, type, color, description, isActive },
      create: { id, hijriMonth, hijriDay, name, nameAr: nameAr ?? null, type, color, description, isActive },
    });

    await kvDelete(['islamic-events:public']);

    log.info('islamic event upserted', { id });
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'Event for this date already exists' }, { status: 409 });
    }
    log.error('islamic event upsert failed', { error });
    return NextResponse.json({ error: 'Failed to create/update islamic event' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:islamic-events:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const hijriMonth = (searchParams.get('hijriMonth') || '').slice(0, 2);
  const hijriDay = (searchParams.get('hijriDay') || '').slice(0, 2);

  if (!hijriMonth || !hijriDay || !/^\d{1,2}$/.test(hijriMonth) || !/^\d{1,2}$/.test(hijriDay)) {
    return NextResponse.json({ error: 'hijriMonth and hijriDay are required' }, { status: 400 });
  }

  const id = `event-${Number(hijriMonth)}-${Number(hijriDay)}`;

  try {
    await db.islamicEvent.delete({ where: { id } });
    await kvDelete(['islamic-events:public']);
    log.info('islamic event deleted', { id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    log.error('islamic event delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete islamic event' }, { status: 500 });
  }
}
