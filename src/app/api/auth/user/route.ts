import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { hashPassword, verifyPassword } from '@/lib/password';
import { sendVerificationEmail } from '@/lib/email';
import { generateToken, hashToken, TOKEN_EXPIRY } from '@/lib/tokens';

async function getUserId(req: NextRequest): Promise<string | null> {
  const session = await getServerSession(authOptions);
  return (session?.user as { id?: string } | undefined)?.id ?? null;
}

export async function GET(req: NextRequest) {
  try {
    const userId = await getUserId(req);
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

    return NextResponse.json({ user });
  } catch (err) {
    console.error('[user GET] error:', err);
    return NextResponse.json({ error: 'Failed to fetch profile' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`user:update:${ip}`, { limit: 20, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await req.json();
    const { name, image, preferences, currentPassword, newPassword } = body;

    const db = getDb();
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const updateData: Record<string, unknown> = {};

    if (name !== undefined && name.trim()) {
      updateData.name = name.trim();
    }

    if (image !== undefined) {
      updateData.image = image;
    }

    if (preferences !== undefined && typeof preferences === 'object') {
      updateData.preferences = { ...(user.preferences as Record<string, unknown> || {}), ...preferences };
    }

    if (currentPassword && newPassword) {
      if (!user.passwordHash) {
        return NextResponse.json({ error: 'Cannot change password for social login accounts' }, { status: 400 });
      }
      if (!verifyPassword(currentPassword, user.passwordHash)) {
        return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
      }
      if (newPassword.length < 8) {
        return NextResponse.json({ error: 'New password must be at least 8 characters' }, { status: 400 });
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

    return NextResponse.json({ user: updatedUser });
  } catch (err) {
    console.error('[user PATCH] error:', err);
    return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const ip = getClientIp(req);
    if (!(await checkRateLimit(`user:delete:${ip}`, { limit: 2, windowMs: 3600_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const { password, confirm } = await req.json();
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
      if (!verifyPassword(password, user.passwordHash)) {
        return NextResponse.json({ error: 'Incorrect password' }, { status: 400 });
      }
    }

    await db.user.delete({ where: { id: userId } });

    return NextResponse.json({ success: true, message: 'Account deleted' });
  } catch (err) {
    console.error('[user DELETE] error:', err);
    return NextResponse.json({ error: 'Failed to delete account' }, { status: 500 });
  }
}