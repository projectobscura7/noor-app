/**
 * Server-side helpers shared by the /api/auth/2fa routes.
 */
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { NO_STORE } from '@/lib/cache-headers';

export interface TwoFactorSession {
  userId: string;
  currentSessionId: string | null;
}

export async function getTwoFactorSession(): Promise<TwoFactorSession | null> {
  const session = await getServerSession(authOptions);
  const user = (session?.user ?? null) as { id?: string; currentSessionId?: string | null } | null;
  if (!user?.id) return null;
  return { userId: user.id, currentSessionId: user.currentSessionId ?? null };
}

/** JSON error with a machine-readable `code` alongside the `error` envelope. */
export function twoFactorError(code: string, message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message, code }, { status, headers: NO_STORE });
}

export function twoFactorJson(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: NO_STORE });
}
