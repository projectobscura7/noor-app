import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { isDbAvailable } from '@/lib/db';
import { hashToken } from '@/lib/tokens';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('newsletter/verify');
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  // F019/M1: unlimited unauthenticated DB lookups + an email-state oracle.
  if (!(await checkRateLimit(`newsletter-verify:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 }))) {
    return NextResponse.redirect(new URL('/newsletter/verify?error=too_many', request.url));
  }

  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  const rawEmail = searchParams.get('email');
  const email = rawEmail ? rawEmail.trim().toLowerCase() : '';

  if (!token || !email || token.length > 256 || email.length > 254) {
    return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_link', request.url));
  }

  try {
    const db = getDb();
    if (!(await isDbAvailable())) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=unavailable', request.url));
    }

    const tokenHash = hashToken(token);

    const subscriber = await db.newsletterSubscriber.findUnique({ where: { email } });

    // Single generic failure for every invalid state — distinct codes for
    // "already verified" / "wrong token" revealed which emails were pending.
    if (!subscriber || subscriber.verified || subscriber.token !== tokenHash) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_link', request.url));
    }

    if (subscriber.expires && subscriber.expires < new Date()) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_link', request.url));
    }

    await db.newsletterSubscriber.update({
      where: { email },
      data: { verified: true, token: null, expires: null },
    });

    return NextResponse.redirect(new URL('/newsletter/verify?success=true', request.url));
  } catch (error) {
    log.error('newsletter verify failed', { error });
    return NextResponse.redirect(new URL('/newsletter/verify?error=server_error', request.url));
  }
}
