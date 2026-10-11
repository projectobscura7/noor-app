import { NextRequest, NextResponse } from 'next/server';
import { sendEmail } from '@/lib/email';
import { checkRateLimit } from '@/lib/rate-limit';
import { getDb } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
               request.headers.get('x-real-ip') || 
               'unknown';
    
    if (!await checkRateLimit(`contact:${ip}`, { limit: 3, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const body = await request.json();
    const { name, email, subject, message, honeypot } = body;

    // Honeypot spam protection
    if (honeypot) {
      return NextResponse.json({ message: 'Message sent successfully' }, { status: 200 });
    }

    if (!name || !email || !subject || !message) {
      return NextResponse.json({ error: 'All fields are required' }, { status: 400 });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Invalid email address' }, { status: 400 });
    }

    if (message.length < 10 || message.length > 5000) {
      return NextResponse.json({ error: 'Message must be between 10 and 5000 characters' }, { status: 400 });
    }

    const db = getDb();
    if (!(await (await import('@/lib/db')).isDbAvailable())) {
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
    } catch {
      // Ignore DB errors, still send email
    }

    await sendContactEmail(name, email, subject, message);
    
    return NextResponse.json({ message: 'Message sent successfully. We\'ll get back to you soon!' });
  } catch (error) {
    console.error('Contact form error:', error);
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