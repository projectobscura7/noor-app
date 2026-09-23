/**
 * Phase C4 — verse of the day.
 *
 * Pool lives in the `VerseOfTheDay` table (seeded from the static pool) so
 * admins can curate it; selection stays deterministic per day and identical to
 * the static fallback (shared `getVerseSelection`). Static pool is returned if
 * the DB is unavailable — never fails.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { ensureVersePool } from '@/lib/seed-helpers';
import {
  getVerseOfTheDay,
  getVerseSelection,
  getTodayOccasion,
  type DailyVerse,
} from '@/lib/verse-of-the-day';

// D6: seeding + one query; 30s is ample
export const maxDuration = 30;

/** Optional ?date=YYYY-MM-DD (preview/testing). Falls back to today. */
function parseDate(raw: string | null): Date | null {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const [y, m, d] = raw.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = parseDate(searchParams.get('date')) ?? new Date();

  const selection = getVerseSelection(date);
  const staticVerse = getVerseOfTheDay(date);
  const occasion = getTodayOccasion(date);

  await ensureVersePool();

  if (await isDbAvailable()) {
    try {
      const rows = await db.verseOfTheDay.findMany({
        where: { key: selection.key },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      if (rows.length > 0) {
        // Prefer the row matching the deterministic static pick (so admin edits
        // to that verse win); otherwise take the pool position. Keeps selection
        // identical to the static pool by construction.
        const row =
          rows.find((r) => r.surah === staticVerse.surah && r.ayah === staticVerse.ayah) ??
          rows[selection.index % rows.length];
        const verse: DailyVerse = {
          surah: row.surah,
          ayah: row.ayah,
          text: row.text,
          arabic: row.arabic,
          name: row.name,
          occasion: row.occasion ?? undefined,
          occasionEmoji: row.occasionEmoji ?? undefined,
        };
        return NextResponse.json(
          { verse, occasion, key: selection.key, source: 'db' },
          { headers: { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400' } }
        );
      }
    } catch {
      // fall through to static
    }
  }

  return NextResponse.json({ verse: staticVerse, occasion, key: selection.key, source: 'static' });
}
