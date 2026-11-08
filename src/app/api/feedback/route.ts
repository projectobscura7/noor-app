import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { getSessionUserId } from '@/lib/auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('feedback');
export const maxDuration = 30;

const schema = z
  .object({
    type: z.enum(['BUG', 'FEATURE', 'RATING', 'GENERAL', 'CONTACT']),
    title: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(10_000),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    url: z.string().max(2000).optional(),
    userAgent: z.string().max(500).optional(),
    rating: z.number().int().min(1).max(5).optional(),
    honeypot: z.string().optional(),
  })
  .superRefine((value, ctx) => {
    // A RATING submission is meaningless without its stars.
    if (value.type === 'RATING' && value.rating === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rating'],
        message: 'rating is required for RATING feedback',
      });
    }
  });

export async function POST(request: NextRequest) {
  try {
    if (!(await checkRateLimit(`feedback:${getClientIp(request)}`, { limit: 10, windowMs: 60_000 }))) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    // Separate parse so a malformed body is a 400, not a 500.
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const { type, title, content, email, url, userAgent, rating, honeypot } = parsed.data;

    // Honeypot spam protection (bots fill the hidden field)
    if (honeypot) {
      return NextResponse.json({ message: 'Feedback submitted successfully' }, { status: 200 });
    }

    const db = getDb();
    if (!(await isDbAvailable())) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    // F023: userId comes from the session, never from the request body.
    const userId = await getSessionUserId();

    const feedback = await db.feedback.create({
      data: {
        type,
        title,
        content,
        userId,
        // Rating used to be accepted by zod and then silently dropped.
        rating: rating ?? null,
        email,
        url,
        userAgent: userAgent || request.headers.get('user-agent') || undefined,
        status: 'OPEN',
        priority: type === 'BUG' ? 2 : type === 'FEATURE' ? 1 : 0,
      },
    });

    return NextResponse.json({ message: 'Feedback submitted successfully', id: feedback.id });
  } catch (error) {
    log.error('feedback submit failed', { error });
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}
