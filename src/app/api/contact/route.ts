import { parseJsonBody } from '@/lib/read-json';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { sendEmail } from '@/lib/email';
import { escapeHtml, getContactRecipient } from '@/lib/email-shared';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getDb, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';

const log = createLogger('contact');
export const maxDuration = 30;

/** Header fields must not contain CR/LF (email header injection). */
function noCrlf(value: string): boolean {
  return !/[\r\n]/.test(value);
}

const schema = z.object({
  name: z.string().trim().min(1).max(100).refine(noCrlf, 'Invalid name'),
  email: z.string().trim().toLowerCase().email().max(254),
  subject: z.string().trim().min(1).max(200).refine(noCrlf, 'Invalid subject'),
  message: z.string().trim().min(10).max(5000),
  honeypot: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    if (!(await checkRateLimit(`contact:${getClientIp(request)}`, { limit: 3, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const parsed = await parseJsonBody(request, schema);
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
  // Every field is user-controlled: escape it before building the HTML email
  // so a submission cannot inject markup or links into the operator's inbox.
  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safeSubject = escapeHtml(subject);
  const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

  await sendEmail(getContactRecipient(), `Contact Form: ${subject}`, `
    <p><strong>From:</strong> ${safeName} (${safeEmail})</p>
    <p><strong>Subject:</strong> ${safeSubject}</p>
    <p><strong>Message:</strong></p>
    <p>${safeMessage}</p>
    <hr>
    <p><small>Sent from Noor Contact Form at ${new Date().toISOString()}</small></p>
  `);
}
