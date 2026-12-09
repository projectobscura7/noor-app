import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-helpers';
import { db, isDbAvailable } from '@/lib/db';
import { isEmailConfigured } from '@/lib/email-shared';
import { isResendTestingSender } from '@/lib/email-config';

// D6: aggregate counts are fast; 30s is ample
export const maxDuration = 30;

/** Non-sensitive email health for the admin dashboard. */
function emailStatus(): { emailConfigured: boolean; emailTestingSender: boolean } {
  return {
    emailConfigured: isEmailConfigured(),
    emailTestingSender: isResendTestingSender(process.env.EMAIL_FROM),
  };
}

function systemInfo(dbAvailable: boolean) {
  return {
    appVersion: '1.0.0',
    framework: 'Next.js 16',
    database: dbAvailable ? 'PostgreSQL (Prisma)' : 'Vercel Serverless (no DB)',
    dbAvailable,
    ...emailStatus(),
  };
}

const FALLBACK_STATS = {
  contentCount: 0,
  mediaCount: 0,
  ebookCount: 0,
  sections: 6,
  features: 8,
  recentActivity: [] as { id: string; action: string; target: string; timestamp: string }[],
  systemInfo: systemInfo(false),
};

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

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
      systemInfo: systemInfo(true),
    });
  } catch {
    return NextResponse.json(FALLBACK_STATS);
  }
}