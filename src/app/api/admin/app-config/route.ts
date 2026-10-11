import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';

export const maxDuration = 30;

async function checkDb() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  return null;
}

function requireAuth(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return null;
}

export async function GET(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const section = searchParams.get('section');

  const configs = await db.appConfig.findMany({
    where: section ? { section } : {},
    orderBy: { section: 'asc' },
  });

  return NextResponse.json({ configs });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const body = await request.json();
    const { key, value, type = 'json', section = 'general', isPublic = false } = body;

    if (!key) {
      return NextResponse.json({ error: 'key is required' }, { status: 400 });
    }

    if (!['json', 'string', 'number', 'boolean'].includes(type)) {
      return NextResponse.json({ error: 'type must be one of: json, string, number, boolean' }, { status: 400 });
    }

    let parsedValue: any = value;
    if (type === 'number') parsedValue = Number(value);
    else if (type === 'boolean') parsedValue = Boolean(value);
    else if (type === 'json' && typeof value === 'string') {
      try { parsedValue = JSON.parse(value); } catch { return NextResponse.json({ error: 'Invalid JSON for type json' }, { status: 400 }); }
    }

    const config = await db.appConfig.upsert({
      where: { key },
      update: { value: parsedValue, type, section, isPublic },
      create: { key, value: parsedValue, type, section, isPublic },
    });

    return NextResponse.json({ config }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to create/update config' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const key = searchParams.get('key');

  if (!key) {
    return NextResponse.json({ error: 'key is required' }, { status: 400 });
  }

  try {
    await db.appConfig.delete({ where: { key } });
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as any).code === 'P2025') {
      return NextResponse.json({ error: 'Config not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to delete config' }, { status: 500 });
  }
}
