import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { cdnCacheHeaders, NO_STORE } from '@/lib/cache-headers';
import { createLogger } from '@/lib/logger';
import { readJsonBody } from '@/lib/read-json';

const log = createLogger('dhikr');

// D6: DB lookups are fast; 30s is ample
export const maxDuration = 30;

/** D6: the type catalog is static — let the CDN hold it for a day. */
const DHIKR_TYPES_TTL_SEC = 24 * 60 * 60;

const DHIKR_TYPES = [
  { type: 'subhanallah', label: 'Subhanallah', phrase: 'سبحان الله', target: 33, reward: 'Forgiveness of sins' },
  { type: 'alhamdulillah', label: 'Alhamdulillah', phrase: 'الحمد لله', target: 33, reward: 'Fills the scales with good deeds' },
  { type: 'allahuakbar', label: 'Allahu Akbar', phrase: 'الله أكبر', target: 34, reward: 'Protection from Hellfire' },
  { type: 'la-ilaha-illallah', label: 'La ilaha illallah', phrase: 'لا إله إلا الله', target: 100, reward: 'Best form of remembrance' },
  { type: 'astaghfirullah', label: 'Astaghfirullah', phrase: 'أستغفر الله', target: 100, reward: 'Relief from distress' },
  { type: 'subhanallahi-wabihamdihi', label: 'Subhanallahi wa bihamdihi', phrase: 'سبحان الله وبحمده', target: 100, reward: 'Erases sins like foam on the sea' },
];

const VALID_TYPES = new Set(DHIKR_TYPES.map((t) => t.type));

/**
 * GET /api/dhikr — dhikr type catalog (backward-compatible `types` key).
 * Optional: ?date=YYYY-MM-DD&sessions=1 → include the caller's synced sessions.
 * Phase B4/B5: sessions are scoped to the session user (null = legacy bucket).
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const wantSessions = searchParams.get('sessions') === '1';
  const date = searchParams.get('date');
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;

  if (!wantSessions) {
    // D6: the type catalog is static data — safe to cache at the CDN for a day
    return NextResponse.json({ types: DHIKR_TYPES }, { headers: cdnCacheHeaders(DHIKR_TYPES_TTL_SEC) });
  }

  if (date && !dateRe.test(date)) {
    return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
  }

  // A sessions request must never become a publicly cacheable catalog
  // response — a DB outage previously cached a sessions-less body for a day.
  if (!(await isDbAvailable())) {
    return NextResponse.json(
      { types: DHIKR_TYPES, sessions: [], degraded: true },
      { headers: NO_STORE }
    );
  }

  const userId = await getSessionUserId();
  try {
    const owner = await resolveDataOwner(userId);
    const sessions = await db.dhikrSession.findMany({
      where: {
        ...owner,
        ...(date ? { date } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    // Per-user data — never cache at the CDN
    return NextResponse.json({ types: DHIKR_TYPES, sessions }, { headers: NO_STORE });
  } catch (error) {
    // A DB error must not become a silently cacheable types-only response.
    log.error('sessions fetch failed', { error });
    return NextResponse.json({ error: 'Failed to load dhikr sessions' }, { status: 500 });
  }
}

/** POST /api/dhikr — record a completed dhikr session. Body: { type, count, target?, date? } */
export async function POST(request: NextRequest) {
  // A6: throttle public writes (per IP, 60/min — sessions can be frequent)
  if (!(await checkRateLimit(`dhikr:${getClientIp(request)}`, { limit: 60 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }
  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false });
  }
  const userId = await getSessionUserId();

  try {
    const read = await readJsonBody<{
      type?: unknown;
      count?: unknown;
      target?: unknown;
      date?: unknown;
      clientId?: unknown;
    }>(request);
    if (!read.ok) return read.response;
    const body = read.data;
    const { type, count, target } = body;
    const date = typeof body.date === 'string' ? body.date : new Date().toISOString().split('T')[0];

    if (typeof type !== 'string' || !VALID_TYPES.has(type)) {
      return NextResponse.json({ error: 'Invalid dhikr type' }, { status: 400 });
    }
    const countNum = Number(count);
    if (!Number.isFinite(countNum) || countNum < 1 || countNum > 10_000) {
      return NextResponse.json({ error: 'Invalid count (1-10000)' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: 'Invalid date format (YYYY-MM-DD)' }, { status: 400 });
    }

    // Offline clients retry uploads; a stable client id makes the write
    // idempotent instead of appending the same session twice.
    const clientId =
      typeof body.clientId === 'string' && /^[A-Za-z0-9._:-]{1,100}$/.test(body.clientId)
        ? body.clientId
        : undefined;
    if (body.clientId !== undefined && !clientId) {
      return NextResponse.json({ error: 'Invalid client id' }, { status: 400 });
    }

    const owner = await resolveDataOwner(userId);
    const data = {
      ...owner,
      type,
      count: Math.floor(countNum),
      target: clampTarget(target),
      date,
      ...(clientId ? { clientId } : {}),
    };

    const session = clientId
      ? owner.userId
        ? await db.dhikrSession.upsert({
            where: { userId_clientId: { userId: owner.userId, clientId } },
            create: data,
            update: {},
          })
        : await db.dhikrSession.upsert({
            where: { anonymousId_clientId: { anonymousId: owner.anonymousId!, clientId } },
            create: data,
            update: {},
          })
      : await db.dhikrSession.create({ data });

    return NextResponse.json(session, { status: 201 });
  } catch (error) {
    log.error('session write failed', { error });
    return NextResponse.json({ error: 'Failed to save dhikr session' }, { status: 500 });
  }
}

/** Clamp the session target to a sane range (was unbounded: target 1e9 persisted). */
function clampTarget(target: unknown): number {
  const n = Number(target);
  if (!Number.isFinite(n)) return 33;
  return Math.min(10_000, Math.max(1, Math.floor(n)));
}