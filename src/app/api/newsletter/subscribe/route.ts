import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import { generateToken, hashToken } from '@/lib/tokens';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
               request.headers.get('x-real-ip') || 
               'unknown';
    
    if (!await checkRateLimit(`newsletter:${ip}`, { limit: 5, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const body = await request.json();
    const { email, source = 'landing' } = body;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }

    const db = getDb();
    if (!(await (await import('@/lib/db')).isDbAvailable())) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    const existing = await db.newsletterSubscriber.findUnique({ where: { email } });
    
    if (existing) {
      if (existing.verified) {
        return NextResponse.json({ error: 'This email is already subscribed' }, { status: 400 });
      }
      
      // Resend verification for unverified subscriber
      const plainToken = generateToken();
      const tokenHash = hashToken(plainToken);
      const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
      
      await db.newsletterSubscriber.update({
        where: { email },
        data: { token: tokenHash, expires, source },
      });
      
      await sendEmail(email, 'Confirm your newsletter subscription', `
        <p>Thanks for subscribing to the Noor newsletter!</p>
        <p>Please confirm your subscription by clicking the link below:</p>
        <p><a href="${process.env.NEXTAUTH_URL}/newsletter/verify?token=${plainToken}&email=${encodeURIComponent(email)}">Confirm Subscription</a></p>
        <p>This link expires in 24 hours.</p>
      `);
      
      return NextResponse.json({ message: 'Verification email sent. Please check your inbox.' });
    }

    // Create new subscriber
    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    await db.newsletterSubscriber.create({
      data: { email, token: tokenHash, expires, source },
    });

    await sendEmail(email, 'Confirm your newsletter subscription', `
      <p>Thanks for subscribing to the Noor newsletter!</p>
      <p>Please confirm your subscription by clicking the link below:</p>
      <p><a href="${process.env.NEXTAUTH_URL}/newsletter/verify?token=${plainToken}&email=${encodeURIComponent(email)}">Confirm Subscription</a></p>
      <p>This link expires in 24 hours.</p>
    `);

    return NextResponse.json({ message: 'Verification email sent. Please check your inbox.' });
  } catch (error) {
    console.error('Newsletter subscribe error:', error);
    return NextResponse.json({ error: 'Failed to subscribe' }, { status: 500 });
  }
}