import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import {
  DHIKR_LIMITS,
  DHIKR_TYPES,
  isDhikrLanguage,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import {
  seedDhikrFallback,
  toPublicDhikrItem,
  type DhikrLibraryItem,
  type DhikrLibraryResponse,
} from '@/lib/dhikr-content';
import { dhikrMediaUrl } from '@/lib/dhikr-media';
import { normalizeDhikrSearch } from '@/lib/dhikr-search';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('dhikr/library');

export const runtime = 'nodejs';
export const maxDuration = 30;

const GROUP_LIMIT = 200;

export async function GET(request: NextRequest) {
  if (!(await checkRateLimit(`dhikr-library:${getClientIp(request)}`, { limit: 120, windowMs: 60_000 }))) {
    return apiRateLimited();
  }

  const params = new URL(request.url).searchParams;
  const query = (params.get('q') ?? '').trim().slice(0, DHIKR_LIMITS.query);
  const languageRaw = params.get('language') ?? 'all';
  if (languageRaw !== 'all' && !isDhikrLanguage(languageRaw)) {
    return apiError('Invalid language', 400);
  }

  const normalizedQuery = normalizeDhikrSearch(query);
  const language = languageRaw as DhikrLanguage | 'all';

  if (!(await isDbAvailable())) {
    return NextResponse.json(seedDhikrFallback(query, language), { headers: NO_STORE });
  }

  try {
    const where = {
      published: true,
      ...(language !== 'all' ? { language } : {}),
      ...(normalizedQuery ? { searchText: { contains: normalizedQuery } } : {}),
    };

    const rows = (
      await Promise.all(
        DHIKR_TYPES.map((type) =>
          db.dhikrContent.findMany({
            where: { ...where, type },
            orderBy: [{ sortOrder: 'asc' } as const, { createdAt: 'desc' } as const],
            take: GROUP_LIMIT,
          })
        )
      )
    ).flat();

    const groups: Pick<DhikrLibraryResponse, DhikrType> = {
      audio: [],
      video: [],
      text: [],
    };

    for (const row of rows) {
      if (!isDhikrLanguage(row.language)) continue;
      const item: DhikrLibraryItem = {
        id: row.id,
        type: row.type,
        title: row.title,
        description: row.description,
        language: row.language,
        arabic: row.arabic,
        transliteration: row.transliteration,
        translation: row.translation,
        source: row.source,
        body: row.body,
        mediaUrl: dhikrMediaUrl(row),
      };
      groups[row.type].push(toPublicDhikrItem(item));
    }

    return NextResponse.json(
      { ...groups, source: 'database' satisfies DhikrLibraryResponse['source'] },
      { headers: NO_STORE }
    );
  } catch (error) {
    // A missing table (migration not applied yet) should not take the public
    // Dhikr screen down; the bundled audio seed is still useful.
    log.error('library query failed; using seed fallback', { error });
    return NextResponse.json(seedDhikrFallback(query, language), { headers: NO_STORE });
  }
}
