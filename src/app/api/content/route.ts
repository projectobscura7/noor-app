/**
 * Public, read-only landing content (F083).
 *
 * The landing page used to call /api/admin/content, which requires the admin
 * bearer token — so it always returned 401 for real visitors. This route
 * exposes only the public landing sections. Settings rows
 * (`section: 'settings'`, written by /api/admin/settings) are never included.
 */
import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import defaultContent from '@/data/default-content.json';

const log = createLogger('content');

export const maxDuration = 30;

/** Public landing sections only — `settings` is deliberately absent. */
const LANDING_SECTIONS = [
  'hero',
  'features',
  'how',
  'screenshots',
  'stats',
  'faq',
  'cta',
  'footer',
  'nav',
  'social',
  'download',
  'general',
] as const;

const CACHE_TTL_SEC = 5 * 60;

interface ContentValue {
  value: unknown;
  type: string;
  section: string;
}

const DEFAULTS = defaultContent as Record<string, ContentValue>;

function fallbackItems() {
  return Object.entries(DEFAULTS)
    .filter(([, item]) => (LANDING_SECTIONS as readonly string[]).includes(item.section))
    .map(([key, item]) => ({
      key,
      value: item.value,
      type: item.type,
      section: item.section,
    }));
}

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json(fallbackItems(), { headers: cdnCacheHeaders(CACHE_TTL_SEC) });
  }

  try {
    const rows = await db.siteContent.findMany({
      where: { section: { in: [...LANDING_SECTIONS] } },
      orderBy: { section: 'asc' },
      select: { key: true, value: true, type: true, section: true },
    });

    // Never expose a settings row even if one was mis-tagged.
    const items = rows.filter(
      (row) => !row.key.startsWith('settings_') && row.section !== 'settings'
    );

    // An empty table means the CMS has not been seeded — serve the defaults so
    // the landing page is never blank.
    return NextResponse.json(items.length > 0 ? items : fallbackItems(), {
      headers: cdnCacheHeaders(CACHE_TTL_SEC),
    });
  } catch (error) {
    log.error('public content fetch failed', { error });
    return NextResponse.json({ error: 'Failed to fetch content' }, { status: 500 });
  }
}
