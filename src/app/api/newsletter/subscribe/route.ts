import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDbAvailable } from '@/lib/db';
import { sendEmail } from '@/lib/email';
import {
  buildNewsletterConfirmUrl,
  isEmailConfigured,
} from '@/lib/email-shared';
import { generateToken, hashToken } from '@/lib/tokens';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('newsletter/subscribe');
export const maxDuration = 30;

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  source: z.enum(['landing', 'app', 'blog', 'footer', 'other']).default('landing'),
});

export async function POST(request: NextRequest) {
  try {
    if (!(await checkRateLimit(`newsletter:${getClientIp(request)}`, { limit: 5, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const parsed = await parseJsonBody(request, schema);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }
    // F020: normalized once — case-variant duplicates collapsed.
    const { email, source } = parsed.data;

    const db = getDb();
    if (!(await isDbAvailable())) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }
    // Do not create a subscriber that can never confirm in production.
    if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
      return NextResponse.json(
        { error: 'Email delivery is not configured. Newsletter signup is temporarily unavailable.' },
        { status: 503 }
      );
    }

    const existing = await db.newsletterSubscriber.findUnique({ where: { email } });

    if (existing?.verified) {
      return NextResponse.json({ error: 'This email is already subscribed' }, { status: 400 });
    }

    // Resend verification for unverified subscriber (token rotation keeps a
    // leaked link single-use) or create a new subscriber.
    const plainToken = generateToken();
    const tokenHash = hashToken(plainToken);
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    if (existing) {
      await db.newsletterSubscriber.update({
        where: { email },
        data: { token: tokenHash, expires, source },
      });
    } else {
      await db.newsletterSubscriber.create({
        data: { email, token: tokenHash, expires, source },
      });
    }

    let devConfirmationUrl: string | undefined;
    try {
      const confirmUrl = buildNewsletterConfirmUrl(plainToken, email);
      await sendEmail(email, 'Confirm your newsletter subscription', `
        <p>Thanks for subscribing to the Noor newsletter!</p>
        <p>Please confirm your subscription by clicking the link below:</p>
        <p><a href="${confirmUrl}">Confirm Subscription</a></p>
        <p>This link expires in 24 hours.</p>
      `);
    } catch (error) {
      if (process.env.NODE_ENV !== 'production') {
        // Local/test/Resend-testing mode: never leave the subscriber without
        // a visible way to confirm.
        devConfirmationUrl = buildNewsletterConfirmUrl(plainToken, email);
        log.warn('newsletter email not delivered; returning development link', { error });
      } else {
        log.error('newsletter email failed after subscribe', { error });
        return NextResponse.json(
          { error: 'Subscription created, but the confirmation email could not be sent. Please try again later.' },
          { status: 502 }
        );
      }
    }

    return NextResponse.json({
      message: 'Verification email sent. Please check your inbox.',
      ...(devConfirmationUrl ? { devConfirmationUrl } : {}),
    });
  } catch (error) {
    log.error('newsletter subscribe failed', { error });
    return NextResponse.json({ error: 'Failed to subscribe' }, { status: 500 });
  }
}
