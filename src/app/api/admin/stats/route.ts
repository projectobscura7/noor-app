import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';

// D6: aggregate counts are fast; 30s is ample
export const maxDuration = 30;

const FALLBACK_STATS = {
  contentCount: 0,
  mediaCount: 0,
  ebookCount: 0,
  sections: 6,
  features: 8,
  recentActivity: [] as { id: string; action: string; target: string; timestamp: string }[],
  systemInfo: {
    appVersion: '1.0.0',
    framework: 'Next.js 16',
    database: 'Vercel Serverless (no DB)',
    dbAvailable: false,
  },
};

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(FALLBACK_STATS);
  }

  try {
    const [contentCount, mediaCount, ebookCount, recentContent] = await Promise.all([
      db.siteContent.count(),
      db.mediaFile.count(),
      db.ebook.count(),
      db.siteContent.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 5,
      }),
    ]);

    return NextResponse.json({
      ...FALLBACK_STATS,
      contentCount,
      mediaCount,
      ebookCount,
      recentActivity: recentContent.map((c) => ({
        id: c.id,
        action: 'Updated',
        target: c.key.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
        timestamp: c.updatedAt,
      })),
      systemInfo: {
        appVersion: '1.0.0',
        framework: 'Next.js 15',
        database: 'PostgreSQL (Prisma)',
        dbAvailable: true,
      },
    });
  } catch {
    return NextResponse.json(FALLBACK_STATS);
  }
}