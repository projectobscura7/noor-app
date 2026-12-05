import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiRateLimited } from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import {
  DHIKR_LIBRARY_LIMITS,
  DHIKR_LIMITS,
  DHIKR_TYPES,
  isDhikrLanguage,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import {
  seedDhikrFallback,
  type DhikrLibraryItem,
  type DhikrLibraryResponse,
} from '@/lib/dhikr-content';
import { mapDhikrContentRow } from '@/lib/dhikr-dto';
import { normalizeDhikrSearch } from '@/lib/dhikr-search';
import { createLogger } from '@/lib/logger';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

const log = createLogger('dhikr/library');

export const runtime = 'nodejs';
export const maxDuration = 30;

const COLLECTION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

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

  const collection = (params.get('collection') ?? '').trim();
  if (collection && !COLLECTION_ID_RE.test(collection)) {
    return apiError('Invalid collection', 400);
  }
  const featuredOnly = params.get('featured') === '1';

  const normalizedQuery = normalizeDhikrSearch(query);
  const language = languageRaw as DhikrLanguage | 'all';

  if (!(await isDbAvailable())) {
    return NextResponse.json(
      seedDhikrFallback(query, language, { collection, featuredOnly }),
      { headers: NO_STORE }
    );
  }

  try {
    const collectionCountWhere = {
      published: true,
      ...(language !== 'all' ? { language } : {}),
      ...(normalizedQuery ? { searchText: { contains: normalizedQuery } } : {}),
    };
    const contentWhere = {
      ...collectionCountWhere,
      ...(collection ? { collections: { some: { id: collection } } } : {}),
      ...(featuredOnly ? { featured: true } : {}),
    };
    const includeCollections = {
      collections: {
        select: { id: true, name: true },
        orderBy: [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }],
      },
    };

    const [byType, collectionRows, featuredRows] = await Promise.all([
      Promise.all(
        DHIKR_TYPES.map((type) =>
          db.dhikrContent.findMany({
            where: { ...contentWhere, type },
            include: includeCollections,
            orderBy: [{ sortOrder: 'asc' } as const, { createdAt: 'desc' } as const],
            take: DHIKR_LIBRARY_LIMITS.group,
          })
        )
      ),
      db.dhikrCollection.findMany({
        where: { items: { some: collectionCountWhere } },
        select: {
          id: true,
          name: true,
          _count: { select: { items: { where: collectionCountWhere } } },
        },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        take: DHIKR_LIBRARY_LIMITS.collections,
      }),
      !normalizedQuery && !collection
        ? db.dhikrContent.findMany({
            where: {
              published: true,
              featured: true,
              ...(language !== 'all' ? { language } : {}),
            },
            include: includeCollections,
            orderBy: [
              { featuredOrder: 'asc' as const },
              { sortOrder: 'asc' as const },
              { createdAt: 'desc' as const },
            ],
            take: DHIKR_LIBRARY_LIMITS.featured,
          })
        : Promise.resolve([]),
    ]);

    const groups = Object.fromEntries(
      DHIKR_TYPES.map((type) => [type, [] as DhikrLibraryItem[]])
    ) as Record<DhikrType, DhikrLibraryItem[]>;

    for (const row of byType.flat()) {
      if (!isDhikrLanguage(row.language)) continue;
      groups[row.type].push(mapDhikrContentRow(row));
    }

    const featured = featuredRows
      .filter((row) => isDhikrLanguage(row.language))
      .map(mapDhikrContentRow);

    const collections = collectionRows.map((row) => ({
      id: row.id,
      name: row.name,
      itemCount: row._count.items,
    }));

    return NextResponse.json(
      {
        ...groups,
        featured,
        collections,
        source: 'database' satisfies DhikrLibraryResponse['source'],
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    // A missing table (migration not applied yet) should not take the public
    // Dhikr screen down; the bundled audio seed is still useful.
    log.error('library query failed; using seed fallback', { error });
    return NextResponse.json(
      seedDhikrFallback(query, language, { collection, featuredOnly }),
      { headers: NO_STORE }
    );
  }
}
