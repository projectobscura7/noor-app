import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { kvDelete } from '@/lib/kv';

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
  const includeInactive = searchParams.get('all') === 'true';

  const methods = await db.prayerMethod.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });

  return NextResponse.json({ methods });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const body = await request.json();
    const { id, name, displayName, params, isActive = true, sortOrder = 0 } = body;

    if (!id || !name || !displayName) {
      return NextResponse.json({ error: 'id, name, and displayName are required' }, { status: 400 });
    }

    if (!/^[a-z0-9_]+$/.test(id)) {
      return NextResponse.json({ error: 'id must be lowercase alphanumeric with underscores' }, { status: 400 });
    }

    const method = await db.prayerMethod.upsert({
      where: { id },
      update: { name, displayName, params: params ?? {}, isActive, sortOrder },
      create: { id, name, displayName, params: params ?? {}, isActive, sortOrder },
    });

    await kvDelete(['prayer-methods:public']);

    return NextResponse.json({ method }, { status: 201 });
  } catch (error) {
    if ((error as any).code === 'P2002') {
      return NextResponse.json({ error: 'Prayer method with this id already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create/update prayer method' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 });
  }

  try {
    await db.prayerMethod.delete({ where: { id } });
    await kvDelete(['prayer-methods:public']);
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as any).code === 'P2025') {
      return NextResponse.json({ error: 'Prayer method not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to delete prayer method' }, { status: 500 });
  }
}