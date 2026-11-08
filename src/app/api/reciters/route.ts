import { NextResponse } from 'next/server';
import { db, isDbAvailable } from '@/lib/db';
import { reciters as RECITERS } from '@/data/surahs';
import { cachedJson } from '@/lib/kv';

export const maxDuration = 30;

const STATIC_BY_ID = new Map(RECITERS.map((r) => [r.id, r]));

/** DB rows seed `quality` as an array of available bitrates (Int[]). */
function toBitrate(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (Array.isArray(raw)) {
    const first = raw.find((q) => typeof q === 'number' && Number.isFinite(q));
    if (typeof first === 'number') return first;
  }
  return undefined;
}

export async function GET() {
  if (!(await isDbAvailable())) {
    return NextResponse.json({ reciters: RECITERS, source: 'static' });
  }

  try {
    const reciters = await cachedJson('reciters:public:v2', 3600, async () => {
      const rows = await db.reciter.findMany({
        where: { isActive: true },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, name: true, nameArabic: true, style: true, quality: true, folder: true, surahUrl: true },
      });
      return rows.map(r => {
        const base = STATIC_BY_ID.get(r.id);
        const folder = r.folder ?? base?.folder;
        return {
          id: r.id,
          name: r.name,
          nameArabic: r.nameArabic,
          style: r.style,
          // Keep the client contract: a single bitrate number, never an array.
          // everyayah reciters derive their bitrate from `folder` instead.
          quality: base?.quality ?? (folder ? undefined : toBitrate(r.quality)),
          folder,
          surahUrl: r.surahUrl,
        };
      });
    });

    return NextResponse.json(
      { reciters: reciters ?? RECITERS, source: reciters ? 'db' : 'static' },
      { headers: { 'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400' } }
    );
  } catch {
    return NextResponse.json({ reciters: RECITERS, source: 'static' });
  }
}