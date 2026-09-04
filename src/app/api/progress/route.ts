import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json([]);
  }
  try {
    const progress = await db.readingProgress.findMany({
      orderBy: { readAt: 'desc' },
    });
    return NextResponse.json(progress);
  } catch {
    return NextResponse.json([], { status: 200 });
  }
}

export async function POST(request: NextRequest) {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ success: true, persisted: false });
  }
  try {
    const body = await request.json();
    const { surahNumber, ayahNumber } = body;

    await db.readingProgress.upsert({
      where: { surahNumber_ayahNumber: { surahNumber, ayahNumber } },
      create: { surahNumber, ayahNumber },
      update: { readAt: new Date() },
    });

    await db.lastRead.upsert({
      where: { id: 'last-read' },
      create: { id: 'last-read', surahNumber, ayahNumber },
      update: { surahNumber, ayahNumber },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Progress error:', error);
    return NextResponse.json({ success: true, persisted: false });
  }
}