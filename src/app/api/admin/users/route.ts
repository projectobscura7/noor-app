import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/users');
export const maxDuration = 30;

const SORTABLE = ['createdAt', 'updatedAt', 'email', 'name'] as const;
const ORDERS = ['asc', 'desc'] as const;

// Whitelist only admin-editable, non-auth fields (F001): passwordHash,
// twoFactorSecret, provider, providerAccountId, lastLoginAt etc. are
// deliberately NOT here — accepting them allowed account takeover.
// `email` IS admin-editable (the UI edit dialog sends it); duplicates are
// rejected with 409 below.
const patchSchema = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().trim().max(100).optional(),
    email: z.email().max(254).optional(),
    image: z.url().max(2000).nullable().optional(),
    emailVerified: z.union([z.string().datetime(), z.null()]).optional(),
    preferences: z.record(z.string(), z.unknown()).optional(),
    twoFactorEnabled: z.boolean().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10) || 20));
    const search = (searchParams.get('search') || '').slice(0, 100);
    const sortRaw = searchParams.get('sort') || 'createdAt';
    const orderRaw = searchParams.get('order') || 'desc';
    const sort = (SORTABLE as readonly string[]).includes(sortRaw) ? sortRaw : 'createdAt';
    const order = (ORDERS as readonly string[]).includes(orderRaw) ? orderRaw : 'desc';

    const skip = (page - 1) * limit;

    const where = search
      ? {
          OR: [
            { email: { contains: search, mode: 'insensitive' as const } },
            { name: { contains: search, mode: 'insensitive' as const } },
          ],
        }
      : {};

    const [users, total] = await Promise.all([
      db.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sort]: order },
        select: {
          id: true,
          email: true,
          name: true,
          image: true,
          emailVerified: true,
          provider: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              bookmarks: true,
              prayerLogs: true,
              dhikrSessions: true,
              blogPosts: true,
            },
          },
        },
      }),
      db.user.count({ where }),
    ]);

    return NextResponse.json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    log.error('admin users fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:users:patch:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { id, ...data } = parsed.data;

    const user = await db.user.update({
      where: { id },
      data: {
        ...data,
        // Preserve the historical behaviour of normalising e-mail casing so
        // lookups stay consistent with registration.
        email: data.email ? data.email.toLowerCase() : undefined,
        preferences: data.preferences as Prisma.InputJsonValue | undefined,
      },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        emailVerified: true,
        provider: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    log.info('admin updated user', { userId: id });
    return NextResponse.json({ user });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }
      if (error.code === 'P2002') {
        return NextResponse.json({ error: 'Email already in use' }, { status: 409 });
      }
    }
    log.error('admin user update failed', { error });
    return NextResponse.json({ error: 'Failed to update user' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:users:delete:${ip}`, { limit: 30, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || id.length > 64) {
      return NextResponse.json({ error: 'User ID required' }, { status: 400 });
    }

    await db.user.delete({ where: { id } });

    log.info('admin deleted user', { userId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    log.error('admin user delete failed', { error });
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 });
  }
}
