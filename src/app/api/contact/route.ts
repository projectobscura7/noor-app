import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sendEmail } from '@/lib/email';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getDb, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';

const log = createLogger('contact');
export const maxDuration = 30;

const schema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(254),
  subject: z.string().trim().min(1).max(200),
  message: z.string().trim().min(10).max(5000),
  honeypot: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    if (!(await checkRateLimit(`contact:${getClientIp(request)}`, { limit: 3, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'All fields are required and valid' },
        { status: 400 }
      );
    }
    const { name, email, subject, message, honeypot } = parsed.data;

    // Honeypot spam protection
    if (honeypot) {
      return NextResponse.json({ message: 'Message sent successfully' }, { status: 200 });
    }

    if (!(await isDbAvailable())) {
      // Still try to send email even if DB is unavailable
      await sendContactEmail(name, email, subject, message);
      return NextResponse.json({ message: 'Message sent successfully' });
    }

    try {
      // Store in database if available
      const db = getDb();
      await db.feedback.create({
        data: {
          type: 'CONTACT',
          title: subject,
          content: message,
          email,
        },
      });
    } catch (error) {
      // Email still goes out even if the DB write failed — but log it.
      log.warn('contact DB write failed', { error });
    }

    await sendContactEmail(name, email, subject, message);

    return NextResponse.json({ message: 'Message sent successfully. We\'ll get back to you soon!' });
  } catch (error) {
    log.error('contact form failed', { error });
    return NextResponse.json({ error: 'Failed to send message. Please try again later.' }, { status: 500 });
  }
}

async function sendContactEmail(name: string, email: string, subject: string, message: string) {
  const appUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';

  await sendEmail('noreply@noor.app', `Contact Form: ${subject}`, `
    <p><strong>From:</strong> ${name} (${email})</p>
    <p><strong>Subject:</strong> ${subject}</p>
    <p><strong>Message:</strong></p>
    <p>${message.replace(/\n/g, '<br>')}</p>
    <hr>
    <p><small>Sent from Noor Contact Form at ${new Date().toISOString()}</small></p>
  `);
}
