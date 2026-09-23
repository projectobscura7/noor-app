import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('collections');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

/** Phase B4: collections are scoped to the session user (null bucket = legacy). */
export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }
  const userId = await getSessionUserId();
  try {
    const collections = await db.bookmarkCollection.findMany({
      where: { userId: userId ?? null },
      orderBy: { createdAt: 'desc' },
      include: { bookmarks: true },
    });
    return NextResponse.json(collections);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 20/min — collection creation is rare)
  if (!(await checkRateLimit(`collections:${getClientIp(request)}`, { limit: 20 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    const body = await request.json();
    return NextResponse.json({ success: true, persisted: false, id: `local-${Date.now()}`, name: body.name, description: body.description, color: body.color || '#059669' }, { status: 200 });
  }
  const userId = await getSessionUserId();
  try {
    const body = await request.json();
    const { name, description, color } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Collection name is required' }, { status: 400 });
    }

    const collection = await db.bookmarkCollection.create({
      data: { userId, name, description, color: color || '#059669' },
    });

    return NextResponse.json(collection, { status: 201 });
  } catch (error) {
    log.error('create failed', { error });
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false });
  }
  const userId = await getSessionUserId();
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ success: true, persisted: false });
    }

    // B4: ownership check — 404 (not 403) to avoid resource enumeration
    const existing = await db.bookmarkCollection.findUnique({ where: { id } });
    if (!existing || (existing.userId ?? null) !== (userId ?? null)) {
      return NextResponse.json({ error: 'Collection not found' }, { status: 404 });
    }

    await db.bookmarkCollection.delete({
      where: { id },
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ success: true, persisted: false });
  }
}