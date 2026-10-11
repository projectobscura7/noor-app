import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashToken } from '@/lib/tokens';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get('token');
  const email = searchParams.get('email');

  if (!token || !email) {
    return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_link', request.url));
  }

  try {
    const db = getDb();
    if (!(await (await import('@/lib/db')).isDbAvailable())) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=unavailable', request.url));
    }

    const { hashToken } = await import('@/lib/tokens');
    const tokenHash = hashToken(token);

    const subscriber = await db.newsletterSubscriber.findUnique({ where: { email } });
    
    if (!subscriber || subscriber.verified) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_or_verified', request.url));
    }

    if (subscriber.token !== tokenHash) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=invalid_token', request.url));
    }

    if (subscriber.expires && subscriber.expires < new Date()) {
      return NextResponse.redirect(new URL('/newsletter/verify?error=expired', request.url));
    }

    await db.newsletterSubscriber.update({
      where: { email },
      data: { verified: true, token: null, expires: null },
    });

    return NextResponse.redirect(new URL('/newsletter/verify?success=true', request.url));
  } catch (error) {
    console.error('Newsletter verify error:', error);
    return NextResponse.redirect(new URL('/newsletter/verify?error=server_error', request.url));
  }
}