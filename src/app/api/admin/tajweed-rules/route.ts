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

  const rules = await db.tajweedRule.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });

  return NextResponse.json({ rules });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const body = await request.json();
    const { id, label, labelAr, color, description, isActive = true, sortOrder = 0 } = body;

    if (!id || !label || !labelAr || !color || !description) {
      return NextResponse.json({ error: 'id, label, labelAr, color, and description are required' }, { status: 400 });
    }

    if (!/^p\d+$/.test(id)) {
      return NextResponse.json({ error: 'id must match pattern p<number> (e.g., p1, p2)' }, { status: 400 });
    }

    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      return NextResponse.json({ error: 'color must be a hex color code (e.g., #5B9BD5)' }, { status: 400 });
    }

    const rule = await db.tajweedRule.upsert({
      where: { id },
      update: { label, labelAr, color, description, isActive, sortOrder },
      create: { id, label, labelAr, color, description, isActive, sortOrder },
    });

    await kvDelete(['tajweed-rules:public']);

    return NextResponse.json({ rule }, { status: 201 });
  } catch (error) {
    if ((error as any).code === 'P2002') {
      return NextResponse.json({ error: 'Tajweed rule with this id already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create/update tajweed rule' }, { status: 500 });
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
    await db.tajweedRule.delete({ where: { id } });
    await kvDelete(['tajweed-rules:public']);
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as any).code === 'P2025') {
      return NextResponse.json({ error: 'Tajweed rule not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to delete tajweed rule' }, { status: 500 });
  }
}
