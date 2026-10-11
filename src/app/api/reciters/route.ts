import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { reciters as RECITERS } from '@/data/surahs';
import { cachedJson } from '@/lib/kv';

export const maxDuration = 30;

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ reciters: RECITERS, source: 'static' });
  }

  try {
    const reciters = await cachedJson('reciters:public', 3600, async () => {
      const rows = await db.reciter.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, nameArabic: true, style: true, quality: true, folder: true, surahUrl: true },
      });
      return rows.map(r => ({
        id: r.id,
        name: r.name,
        nameArabic: r.nameArabic,
        style: r.style,
        quality: r.quality,
        folder: r.folder,
        surahUrl: r.surahUrl,
      }));
    });

    return NextResponse.json(
      { reciters: reciters ?? RECITERS, source: reciters ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ reciters: RECITERS, source: 'static' });
  }
}