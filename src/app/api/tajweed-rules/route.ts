import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { TAJWEED_RULES, TAJWEED_RULE_LIST } from '@/lib/quran-types';
import { cachedJson } from '@/lib/kv';
import { ensureTajweedRules } from '@/lib/seed-helpers';

export const maxDuration = 30;

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ rules: TAJWEED_RULE_LIST, source: 'static' });
  }

  try {
    // A fresh/restored DB has no rows until this runs once per process.
    await ensureTajweedRules();
    const rules = await cachedJson('tajweed-rules:public', 3600, async () => {
      const rows = await db.tajweedRule.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, label: true, labelAr: true, color: true, description: true },
      });
      if (rows.length === 0) return null; // static fallback, not negatively cached
      return rows.map(r => ({
        id: r.id,
        label: r.label,
        labelAr: r.labelAr,
        color: r.color,
        description: r.description,
      }));
    });

    return NextResponse.json(
      { rules: rules ?? TAJWEED_RULE_LIST, source: rules ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ rules: TAJWEED_RULE_LIST, source: 'static' });
  }
}