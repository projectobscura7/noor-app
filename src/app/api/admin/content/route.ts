import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';
import defaultContent from '@/data/default-content.json';

const log = createLogger('admin/content');

// D6: DB CRUD is fast; 30s is ample
export const maxDuration = 30;

type ContentValue = string | unknown[];

const DEFAULT_CONTENT: Record<string, { value: ContentValue; type: string; section: string }> = defaultContent;

// P2/P3: bound every write. Keys land in a `where` clause; values are JSONB
// (SiteContent.value), so strings, numbers, booleans and one-level arrays/
// objects are accepted with size limits.
const jsonValueSchema = z.union([
  z.string().max(100_000),
  z.number().finite(),
  z.boolean(),
  z.null(),
  z.array(z.unknown()).max(1000),
  z.record(z.string(), z.unknown()),
]);

const contentItemSchema = z
  .object({
    key: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .regex(/^[a-zA-Z0-9_.-]+$/, 'key may only contain letters, digits, dot, underscore, dash'),
    value: jsonValueSchema,
    type: z.string().trim().max(50).optional(),
    section: z.string().trim().max(100).optional(),
  })
  .strict();

const bulkSchema = z.object({ items: z.array(contentItemSchema).min(1).max(200) }).strict();

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(
      Object.entries(DEFAULT_CONTENT).map(([key, val]) => ({
        id: key,
        key,
        value: val.value,
        type: val.type,
        section: val.section,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })),
      { headers: NO_STORE }
    );
  }

  try {
    const content = await db.siteContent.findMany({
      orderBy: { section: 'asc' },
    });
    return NextResponse.json(content, { headers: NO_STORE });
  } catch (error) {
    log.error('content fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch content' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false, note: 'Database not available on Vercel' });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:content:post:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = contentItemSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { key, value, type, section } = parsed.data;

    const content = await db.siteContent.upsert({
      where: { key },
      update: {
        value: value as Prisma.InputJsonValue,
        type: type || 'text',
        section: section || 'general',
      },
      create: {
        key,
        value: value as Prisma.InputJsonValue,
        type: type || 'text',
        section: section || 'general',
      },
    });

    return NextResponse.json(content);
  } catch (error) {
    log.error('content upsert failed', { error });
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false, note: 'Database not available on Vercel' });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:content:put:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = bulkSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }

    const results = await Promise.all(
      parsed.data.items.map((item) =>
        db.siteContent.upsert({
          where: { key: item.key },
          update: {
            value: item.value as Prisma.InputJsonValue,
            type: item.type || 'text',
            section: item.section || 'general',
          },
          create: {
            key: item.key,
            value: item.value as Prisma.InputJsonValue,
            type: item.type || 'text',
            section: item.section || 'general',
          },
        })
      )
    );

    return NextResponse.json({ success: true, count: results.length });
  } catch (error) {
    log.error('content bulk update failed', { error });
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
}