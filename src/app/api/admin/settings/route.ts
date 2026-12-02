import { parseJsonBody } from '@/lib/read-json';
import { requireAdmin } from '@/lib/api-helpers';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';
import { NO_STORE } from '@/lib/cache-headers';

const log = createLogger('admin/settings');

// D6: DB CRUD is fast; 30s is ample
export const maxDuration = 30;

const SETTINGS_PREFIX = 'settings_';

const DEFAULT_SETTINGS: Record<string, string> = {
  'site_name': 'Noor',
  'site_description': 'Your trusted Islamic companion — Prayer times, Quran, Dhikr, Qibla & more.',
  'primary_color': '#059669',
  'show_install_prompt': 'true',
  'analytics_enabled': 'false',
};

// PUT takes a flat map of settings. Bound count, key shape, and value size so
// a single request can't write thousands of oversized rows.
const settingsSchema = z
  .record(
    z.string().trim().min(1).max(100).regex(/^[a-zA-Z0-9_.-]+$/),
    z.string().max(10_000)
  )
  .refine((obj) => Object.keys(obj).length <= 200, { message: 'Too many settings (max 200)' });

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return NextResponse.json(DEFAULT_SETTINGS, { headers: NO_STORE });
  }

  try {
    const settings = await db.siteContent.findMany({
      where: { section: 'settings' },
    });

    const settingsMap: Record<string, string> = { ...DEFAULT_SETTINGS };
    for (const s of settings) {
      // Rows are stored as `settings_<key>`; strip the prefix so GET returns
      // exactly the flat map that PUT accepts (round-trip).
      const key = s.key.startsWith(SETTINGS_PREFIX)
        ? s.key.slice(SETTINGS_PREFIX.length)
        : s.key;
      if (typeof s.value === 'string') settingsMap[key] = s.value;
    }

    return NextResponse.json(settingsMap, { headers: NO_STORE });
  } catch (error) {
    log.error('settings fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch settings' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  if (!(await isDbAvailable())) {
    return NextResponse.json({ error: 'Database not available' }, { status: 503 });
  }

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`admin:settings:put:${ip}`, { limit: 60, windowMs: 60_000 }))) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  try {
    const parsed = await parseJsonBody(request, settingsSchema);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.issues.map((i) => i.message) },
        { status: 400 }
      );
    }
    const entries = Object.entries(parsed.data);

    // Atomic: settings are read as one object by the UI and by email/site
    // metadata, so a partial save would expose mixed generations.
    await db.$transaction(
      entries.map(([key, value]) =>
        db.siteContent.upsert({
          where: { key: `${SETTINGS_PREFIX}${key}` },
          update: { value },
          create: { key: `${SETTINGS_PREFIX}${key}`, value, type: 'text', section: 'settings' },
        })
      )
    );

    log.info('settings updated', { count: entries.length });
    return NextResponse.json({ success: true, count: entries.length });
  } catch (error) {
    log.error('settings update failed', { error });
    return NextResponse.json({ success: false, error: 'Failed to update settings' }, { status: 500 });
  }
}
