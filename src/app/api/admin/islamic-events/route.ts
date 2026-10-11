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

  const events = await db.islamicEvent.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ hijriMonth: 'asc' }, { hijriDay: 'asc' }],
  });

  return NextResponse.json({ events });
}

export async function POST(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  try {
    const body = await request.json();
    const { hijriMonth, hijriDay, name, nameAr, type, color, description, isActive = true } = body;

    if (!hijriMonth || !hijriDay || !name || !type || !color || !description) {
      return NextResponse.json({ error: 'hijriMonth, hijriDay, name, type, color, and description are required' }, { status: 400 });
    }

    if (hijriMonth < 1 || hijriMonth > 12) {
      return NextResponse.json({ error: 'hijriMonth must be between 1 and 12' }, { status: 400 });
    }
    if (hijriDay < 1 || hijriDay > 30) {
      return NextResponse.json({ error: 'hijriDay must be between 1 and 30' }, { status: 400 });
    }
    if (!['eid', 'holy', 'notable', 'fasting'].includes(type)) {
      return NextResponse.json({ error: 'type must be one of: eid, holy, notable, fasting' }, { status: 400 });
    }
    if (!/^#[0-9A-Fa-f]{6}$/.test(color)) {
      return NextResponse.json({ error: 'color must be a hex color code (e.g., #5B9BD5)' }, { status: 400 });
    }

    const event = await db.islamicEvent.upsert({
      where: { id: `event-${hijriMonth}-${hijriDay}` },
      update: { hijriMonth, hijriDay, name, nameAr: nameAr ?? null, type, color, description, isActive },
      create: { id: `event-${hijriMonth}-${hijriDay}`, hijriMonth, hijriDay, name, nameAr: nameAr ?? null, type, color, description, isActive },
    });

    await kvDelete(['islamic-events:public']);

    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if ((error as any).code === 'P2002') {
      return NextResponse.json({ error: 'Event for this date already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: 'Failed to create/update islamic event' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const authErr = requireAuth(request);
  if (authErr) return authErr;

  const dbErr = await checkDb();
  if (dbErr) return dbErr;

  const { searchParams } = new URL(request.url);
  const hijriMonth = searchParams.get('hijriMonth');
  const hijriDay = searchParams.get('hijriDay');

  if (!hijriMonth || !hijriDay) {
    return NextResponse.json({ error: 'hijriMonth and hijriDay are required' }, { status: 400 });
  }

  const id = `event-${hijriMonth}-${hijriDay}`;

  try {
    await db.islamicEvent.delete({ where: { id } });
    await kvDelete(['islamic-events:public']);
    return NextResponse.json({ success: true });
  } catch (error) {
    if ((error as any).code === 'P2025') {
      return NextResponse.json({ error: 'Event not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to delete islamic event' }, { status: 500 });
  }
}
