/**
 * Server-side public reciter catalog.
 *
 * Shared by `/api/reciters` (client pickers) and the full-surah audio proxy,
 * which needs the admin-configured `surahUrl` template. Stored templates are
 * only exposed when they pass the SSRF-safe validator; invalid rows fall back
 * to the static catalog (which has no full-surah templates).
 */

import { db, isDbAvailable } from '@/lib/db';
import { reciters as STATIC_RECITERS } from '@/data/surahs';
import { cachedJson } from '@/lib/kv';
import { RECITERS_PUBLIC_CACHE_KEY } from '@/lib/cache-keys';
import { ensureReciters } from '@/lib/seed-helpers';
import { validateSurahUrlTemplate } from '@/lib/surah-audio-url';
import type { Reciter } from '@/lib/quran-types';

export interface PublicReciters {
  reciters: Reciter[];
  source: 'db' | 'static';
}

const STATIC_BY_ID = new Map(STATIC_RECITERS.map((r) => [r.id, r]));

/** DB rows seed `quality` as an array of available bitrates (Int[]). */
function toBitrate(raw: unknown): 64 | 128 | undefined {
  if (raw === 64 || raw === 128) return raw;
  if (Array.isArray(raw)) {
    const first = raw.find((q) => q === 64 || q === 128);
    if (first === 64 || first === 128) return first;
  }
  return undefined;
}

/** Trim a stored template to its validated form, or drop it. */
function safeSurahUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  const validation = validateSurahUrlTemplate(raw);
  return validation.valid ? validation.template : undefined;
}

const STATIC_PUBLIC: Reciter[] = STATIC_RECITERS.map((reciter) => ({
  ...reciter,
  surahUrl: safeSurahUrl(reciter.surahUrl),
}));

export async function getPublicReciters(): Promise<PublicReciters> {
  if (!(await isDbAvailable())) {
    return { reciters: STATIC_PUBLIC, source: 'static' };
  }

  try {
    // A fresh/restored DB has no rows until this runs once per process.
    await ensureReciters();
    const reciters = await cachedJson<Reciter[] | null>(
      RECITERS_PUBLIC_CACHE_KEY,
      3600,
      async () => {
        const rows = await db.reciter.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          select: {
            id: true,
            name: true,
            nameArabic: true,
            style: true,
            quality: true,
            folder: true,
            surahUrl: true,
          },
        });
        if (rows.length === 0) return null; // static fallback, not negatively cached
        return rows.map((r) => {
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
            surahUrl: safeSurahUrl(r.surahUrl),
          };
        });
      }
    );

    if (reciters) return { reciters, source: 'db' };
    return { reciters: STATIC_PUBLIC, source: 'static' };
  } catch {
    return { reciters: STATIC_PUBLIC, source: 'static' };
  }
}
