import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { checkAdminAuth } from '@/lib/admin-auth';
import { createLogger } from '@/lib/logger';

const log = createLogger('admin/settings');

// D6: DB CRUD is fast; 30s is ample
export const maxDuration = 30;

const DEFAULT_SETTINGS: Record<string, string> = {
  'site_name': 'Noor',
  'site_description': 'Your trusted Islamic companion — Prayer times, Quran, Dhikr, Qibla & more.',
  'primary_color': '#059669',
  'show_install_prompt': 'true',
  'analytics_enabled': 'false',
};

export async function GET(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json(DEFAULT_SETTINGS);
  }

  try {
    const settings = await db.siteContent.findMany({
      where: { section: 'settings' },
    });

    const settingsMap: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const s of settings) {
      settingsMap[s.key] = s.value;
    }

    return NextResponse.json(settingsMap);
  } catch {
    return NextResponse.json(DEFAULT_SETTINGS);
  }
}

export async function PUT(request: NextRequest) {
  if (!checkAdminAuth(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }
  try {
    const body = await request.json();
    const settings: Record<string, string> = body;

    const entries = Object.entries(settings);

    await Promise.all(
      entries.map(([key, value]) =>
        db.siteContent.upsert({
          where: { key: `settings_${key}` },
          update: { value },
          create: { key: `settings_${key}`, value, type: 'text', section: 'settings' },
        })
      )
    );

    return NextResponse.json({ success: true, count: entries.length });
  } catch (error) {
    log.error('settings update failed', { error });
    return NextResponse.json({ success: true, persisted: false });
  }
}