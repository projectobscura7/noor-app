/**
 * Phase C3 — public edition catalog (translations + tafsirs).
 *
 * DB is the source of truth once seeded; the static data files remain the
 * always-available fallback (offline-first). Rows are returned in the same
 * shape as the static catalogs so the frontend can consume either.
 */
import { NextRequest, NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { ensureEditions } from '@/lib/seed-helpers';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';

// D6: seeding + one query; 30s is ample
export const maxDuration = 30;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const kindParam = searchParams.get('kind');
  const kind = kindParam === 'translation' || kindParam === 'tafsir' ? kindParam : null;

  // Ensure the DB catalog exists + the proxy allowlist is registered
  await ensureEditions();

  if (await isDbAvailable()) {
    try {
      const rows = await db.edition.findMany({
        where: kind ? { kind } : undefined,
        orderBy: { name: 'asc' },
      });
      if (rows.length > 0) {
        return NextResponse.json(
          { editions: rows.map((r) => r.meta), source: 'db', total: rows.length },
          { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } }
        );
      }
    } catch {
      // fall through to static
    }
  }

  const staticEditions: object[] = [
    ...TRANSLATION_EDITIONS.map((e) => ({ ...e, kind: 'translation' })),
    ...TAFSIR_EDITIONS.map((e) => ({ ...e, kind: 'tafsir' })),
  ];
  const editions = kind ? staticEditions.filter((e) => (e as { kind: string }).kind === kind) : staticEditions;

  return NextResponse.json({ editions, source: 'static', total: editions.length });
}
