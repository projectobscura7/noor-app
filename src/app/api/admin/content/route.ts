import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { createLogger } from '@/lib/logger';
import defaultContent from '@/data/default-content.json';

const log = createLogger('admin/content');

// D6: DB CRUD is fast; 30s is ample
export const maxDuration = 30;

type ContentValue = string | unknown[];

const DEFAULT_CONTENT: Record<string, { value: ContentValue; type: string; section: string }> = defaultContent;

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(Object.entries(DEFAULT_CONTENT).map(([key, val]) => ({
      id: key,
      key,
      value: val.value,
      type: val.type,
      section: val.section,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    })));
  }

  try {
    const content = await db.siteContent.findMany({
      orderBy: { section: 'asc' },
    });
    return NextResponse.json(content);
  } catch {
    return NextResponse.json([]);
  }
}

export async function POST(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false, note: 'Database not available on Vercel' });
  }

  try {

    const body = await request.json();
    const { key, value, type, section } = body;

    if (!key || value === undefined) {
      return NextResponse.json({ error: 'Missing key or value' }, { status: 400 });
    }

    const content = await db.siteContent.upsert({
      where: { key },
      update: { value, type: type || 'text', section: section || 'general' },
      create: { key, value, type: type || 'text', section: section || 'general' },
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

  try {

    const body = await request.json();
    const { items } = body;

    if (!Array.isArray(items)) {
      return NextResponse.json({ error: 'Missing items array' }, { status: 400 });
    }

    const results = await Promise.all(
      items.map((item: { key: string; value: string; type?: string; section?: string }) =>
        db.siteContent.upsert({
          where: { key: item.key },
          update: { value: item.value, type: item.type || 'text', section: item.section || 'general' },
          create: { key: item.key, value: item.value, type: item.type || 'text', section: item.section || 'general' },
        })
      )
    );

    return NextResponse.json({ success: true, count: results.length });
  } catch (error) {
    log.error('content bulk update failed', { error });
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
}