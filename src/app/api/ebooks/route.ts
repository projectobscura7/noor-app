import { NextRequest, NextResponse } from 'next/server';
import { apiError, apiDatabaseUnavailable, apiRateLimited } from '@/lib/api-response';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { db, isDbAvailable } from '@/lib/db';
import { BOOK_LANGUAGES, normalizeLanguage } from '@/lib/book-languages';
import {
  EBOOK_MAX_PAGE_SIZE,
  EBOOK_PAGE_SIZE,
  EBOOK_PUBLIC_SELECT,
  FEATURED_LIMIT,
  buildEbookWhere,
  ebookOrderBy,
  mergeCategoryFacets,
  mergeLanguageFacets,
  serializeEbook,
} from '@/lib/ebook-catalog';
import { EBOOK_SORTS } from '@/lib/ebook-types';
import { parsePagination } from '@/lib/pagination';
import { cdnCacheHeaders } from '@/lib/cache-headers';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { createLogger } from '@/lib/logger';

const log = createLogger('ebooks');

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const downloadSchema = z.object({ id: z.string().trim().min(1).max(64) }).strict();

const querySchema = z.object({
  search: z.string().trim().max(100).default(''),
  category: z.string().trim().max(100).default(''),
  language: z.string().trim().max(30).default(''),
  sort: z.enum(EBOOK_SORTS).default('newest'),
  featured: z.string().optional(),
});

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const parsed = querySchema.safeParse({
    search: searchParams.get('search') ?? '',
    category: searchParams.get('category') ?? '',
    language: searchParams.get('language') ?? '',
    sort: searchParams.get('sort') ?? 'newest',
    featured: searchParams.get('featured') ?? undefined,
  });
  if (!parsed.success) {
    return apiError('Invalid search parameters', 400);
  }

  const rawLanguage = parsed.data.language;
  let language: string | null = null;
  if (rawLanguage && rawLanguage.toLowerCase() !== 'all') {
    const code = normalizeLanguage(rawLanguage);
    if (code === 'other') {
      if (rawLanguage.toLowerCase() !== 'other') {
        return apiError('Invalid language', 400);
      }
      language = 'other';
    } else if (!BOOK_LANGUAGES.some((entry) => entry.code === code)) {
      return apiError('Invalid language', 400);
    } else {
      language = code;
    }
  }

  const category =
    parsed.data.category && parsed.data.category.toLowerCase() !== 'all'
      ? parsed.data.category
      : null;
  const featured =
    parsed.data.featured === 'true' || parsed.data.featured === '1';
  const { limit, offset } = parsePagination(searchParams, {
    defaultLimit: EBOOK_PAGE_SIZE,
    maxLimit: EBOOK_MAX_PAGE_SIZE,
  });

  if (!(await isDbAvailable())) {
    return apiDatabaseUnavailable();
  }

  try {
    const filters = {
      search: parsed.data.search,
      category,
      language,
      featured,
    };
    const where = buildEbookWhere(filters);

    // Facets ignore their own filter so the chips stay useful while narrowing.
    const categoryWhere = buildEbookWhere({ ...filters, category: null });
    const languageWhere = buildEbookWhere({ ...filters, language: null });

    const [total, rows, categoryGroups, languageGroups, featuredRows] =
      await Promise.all([
        db.ebook.count({ where }),
        db.ebook.findMany({
          where,
          orderBy: ebookOrderBy(parsed.data.sort),
          skip: offset,
          take: limit,
          select: EBOOK_PUBLIC_SELECT,
        }),
        db.ebook.groupBy({
          by: ['category'],
          where: categoryWhere,
          _count: { _all: true },
        }),
        db.ebook.groupBy({
          by: ['language'],
          where: languageWhere,
          _count: { _all: true },
        }),
        db.ebook.findMany({
          where: { featured: true },
          orderBy: ebookOrderBy('newest'),
          take: FEATURED_LIMIT,
          select: EBOOK_PUBLIC_SELECT,
        }),
      ]);

    const ebooks = rows.map(serializeEbook);
    return NextResponse.json(
      {
        ebooks,
        categories: mergeCategoryFacets(categoryGroups),
        languages: mergeLanguageFacets(languageGroups),
        featured: featuredRows.map(serializeEbook),
        total,
        limit,
        offset,
        hasMore: offset + ebooks.length < total,
      },
      { headers: cdnCacheHeaders(60) }
    );
  } catch (error) {
    log.error('catalog query failed', { error });
    return apiDatabaseUnavailable();
  }
}

export async function POST(request: NextRequest) {
  // Download tracking — no auth required, but rate limited (A6, 30/min per IP)
  if (!(await checkRateLimit(`ebook-dl:${getClientIp(request)}`, { limit: 30 }))) {
    return apiRateLimited();
  }

  let parsed: z.infer<typeof downloadSchema>;
  try {
    parsed = downloadSchema.parse(await request.json());
  } catch {
    return apiError('Invalid request', 400);
  }

  if (!(await isDbAvailable())) {
    // Nothing to track without a DB; the download itself is served elsewhere.
    return NextResponse.json({ success: true, tracked: false });
  }

  try {
    await db.ebook.update({
      where: { id: parsed.id },
      data: { downloads: { increment: 1 } },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return apiError('Ebook not found', 404);
    }
    log.error('download tracking failed', { error });
    return apiError('Failed to track download', 500);
  }
}
