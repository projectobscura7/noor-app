import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashPassword, verifyPassword } from '@/lib/password';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('auth/user');
export const maxDuration = 30;

const patchSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  image: z.url().optional(),
  // Zod v4 runs this refine for an omitted optional field too, so guard the
  // undefined case. Without it, a name-only PATCH (the profile form) threw
  // `Cannot read properties of undefined (reading 'length')` and returned 500.
  preferences: z.record(z.string(), z.unknown()).optional().refine(
    (p) => p === undefined || JSON.stringify(p).length <= 32_000,
    { message: 'preferences too large' }
  ),
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128).optional(),
}).refine(
  (v) => (v.currentPassword === undefined) === (v.newPassword === undefined),
  { message: 'currentPassword and newPassword must be provided together' }
);

const deleteSchema = z.object({
  password: z.string().max(128).optional(),
  confirm: z.boolean(),
});

async function getSession(req: NextRequest) {
  return getServerSession(authOptions);
}

export async function GET(req: NextRequest) {
  try {
    const session = await getSession(req);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getDb();
    const user = await db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        emailVerified: true,
        provider: true,
        providerAccountId: true,
        preferences: true,
        rememberMe: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json({ user }, { headers: NO_STORE });
  } catch (err) {
    log.error('user GET failed', { error: err });
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const session = await getSession(req);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`user:update:${ip}`, { limit: 20, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const parsed = await parseJsonBody(req, patchSchema);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.issues.map(i => i.message) }, { status: 400 });
    }
    const { name, image, preferences, currentPassword, newPassword } = parsed.data;

    const db = getDb();
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (name !== undefined) {
      updateData.name = name;
    }

    if (image !== undefined) {
      updateData.image = image;
    }

    if (preferences !== undefined) {
      updateData.preferences = { ...(user.preferences as Record<string, unknown> || {}), ...preferences };
    }

    if (currentPassword !== undefined && newPassword !== undefined) {
      if (!user.passwordHash) {
        return NextResponse.json({ error: 'Cannot change password for social login accounts' }, { status: 400 });
      }
      if (!(await verifyPassword(currentPassword, user.passwordHash))) {
        return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
      }
      updateData.passwordHash = await hashPassword(newPassword);
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    const updatedUser = await db.user.update({
      where: { id: userId },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        emailVerified: true,
        preferences: true,
        rememberMe: true,
      },
    });

    // Password change invalidates every other device (F040): the jwt callback
    // in lib/auth.ts enforces revokedAt on the next session read.
    if (updateData.passwordHash) {
      await db.userSession.updateMany({
        where: { userId, revokedAt: null, id: { not: session?.user?.currentSessionId ?? '' } },
        data: { revokedAt: new Date() },
      });
    }

    return NextResponse.json({ user: updatedUser });
  } catch (err) {
    log.error('user PATCH failed', { error: err });
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession(req);
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`user:delete:${ip}`, { limit: 2, windowMs: 3600_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const parsed = await parseJsonBody(req, deleteSchema);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid request', details: parsed.error.issues.map(i => i.message) }, { status: 400 });
    }
    const { password, confirm } = parsed.data;
    if (!confirm) {
      return NextResponse.json({ error: 'Please confirm account deletion' }, { status: 400 });
    }

    const db = getDb();
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    if (user.passwordHash) {
      if (!password) {
        return NextResponse.json({ error: 'Password required for deletion' }, { status: 400 });
      }
      if (!(await verifyPassword(password, user.passwordHash))) {
        return NextResponse.json({ error: 'Incorrect password' }, { status: 400 });
      }
    }

    await db.user.delete({ where: { id: userId } });

    return NextResponse.json({ success: true, message: 'Account deleted' });
  } catch (err) {
    log.error('user DELETE failed', { error: err });
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}
