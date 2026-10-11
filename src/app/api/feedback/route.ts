import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 
               request.headers.get('x-real-ip') || 
               'unknown';
    
    if (!await checkRateLimit(`feedback:${ip}`, { limit: 10, windowMs: 60_000 })) {
      return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
    }

    const body = await request.json();
    const { type, title, content, userId, email, url, userAgent } = body;

    if (!type || !['BUG', 'FEATURE', 'RATING', 'GENERAL'].includes(type)) {
      return NextResponse.json({ error: 'Invalid feedback type' }, { status: 400 });
    }

    if (!title || !content) {
      return NextResponse.json({ error: 'Title and content are required' }, { status: 400 });
    }

    if (content.length > 10000) {
      return NextResponse.json({ error: 'Content too long' }, { status: 400 });
    }

    const db = getDb();
    if (!(await (await import('@/lib/db')).isDbAvailable())) {
      return NextResponse.json({ error: 'Service temporarily unavailable' }, { status: 503 });
    }

    const feedback = await db.feedback.create({
      data: {
        type,
        title,
        content,
        userId,
        email,
        url,
        userAgent: userAgent || request.headers.get('user-agent'),
        status: 'OPEN',
        priority: type === 'BUG' ? 2 : type === 'FEATURE' ? 1 : 0,
      },
    });

    return NextResponse.json({ message: 'Feedback submitted successfully', id: feedback.id });
  } catch (error) {
    console.error('Feedback error:', error);
    return NextResponse.json({ error: 'Failed to submit feedback' }, { status: 500 });
  }
}