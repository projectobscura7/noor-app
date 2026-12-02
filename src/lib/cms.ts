import type { Prisma } from '@prisma/client';
import { getDb } from '@/lib/db';

/**
 * Shared CMS data access for the public content pages (blog, FAQ, guides,
 * tutorials). Moved out of the legacy top-level page files so that page
 * modules only export Next.js page keys (metadata, default, …) — Next's
 * generated route types reject extra exports from page files.
 *
 * Lists are paginated in SQL, not in memory: `findMany` fetches one page and a
 * parallel `count` supplies the total. The previous code read every published
 * row (and, for FAQs, every full HTML body) on each request.
 */

const DEFAULT_PAGE_SIZE = 100;
const MAX_PAGE_SIZE = 100;

export interface CmsPageOptions {
  tag?: string;
  search?: string;
  skip?: number;
  take?: number;
}

export interface CmsPage<T> {
  items: T[];
  total: number;
}

const LIST_SELECT = {
  id: true,
  slug: true,
  title: true,
  excerpt: true,
  coverImage: true,
  authorId: true,
  publishedAt: true,
  tags: true,
  readingTime: true,
  author: { select: { id: true, name: true, image: true } },
} as const;

const LIST_WITH_CONTENT_SELECT = {
  ...LIST_SELECT,
  content: true,
} as const;

function buildWhere(tag?: string, search?: string): Prisma.BlogPostWhereInput {
  const where: Prisma.BlogPostWhereInput = {
    status: 'PUBLISHED',
    publishedAt: { lte: new Date() },
  };

  if (tag) {
    where.tags = { has: tag };
  }

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { excerpt: { contains: search, mode: 'insensitive' } },
      { content: { contains: search, mode: 'insensitive' } },
      { tags: { has: search } },
    ];
  }

  return where;
}

function pageArgs(opts: CmsPageOptions): { skip: number; take: number } {
  const skip = Math.max(0, Math.floor(opts.skip ?? 0));
  const take = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.floor(opts.take ?? DEFAULT_PAGE_SIZE))
  );
  return { skip, take };
}

async function fetchPage<T extends Prisma.BlogPostSelect>(
  select: T,
  opts: CmsPageOptions
): Promise<CmsPage<Prisma.BlogPostGetPayload<{ select: T }>>> {
  const db = getDb();
  const where = buildWhere(opts.tag, opts.search);
  const { skip, take } = pageArgs(opts);

  try {
    const [items, total] = await Promise.all([
      db.blogPost.findMany({
        where,
        orderBy: { publishedAt: 'desc' },
        select,
        skip,
        take,
      }),
      db.blogPost.count({ where }),
    ]);
    return { items, total };
  } catch {
    return { items: [], total: 0 };
  }
}

export function getPublishedPostsPage(
  opts: CmsPageOptions = {}
): Promise<CmsPage<Prisma.BlogPostGetPayload<{ select: typeof LIST_SELECT }>>> {
  return fetchPage(LIST_SELECT, opts);
}

export function getFAQsPage(
  opts: CmsPageOptions = {}
): Promise<CmsPage<Prisma.BlogPostGetPayload<{ select: typeof LIST_WITH_CONTENT_SELECT }>>> {
  return fetchPage(LIST_WITH_CONTENT_SELECT, opts);
}

export function getGuidesPage(
  opts: CmsPageOptions = {}
): Promise<CmsPage<Prisma.BlogPostGetPayload<{ select: typeof LIST_SELECT }>>> {
  return fetchPage(LIST_SELECT, opts);
}

export function getTutorialsPage(
  opts: CmsPageOptions = {}
): Promise<CmsPage<Prisma.BlogPostGetPayload<{ select: typeof LIST_SELECT }>>> {
  return fetchPage(LIST_SELECT, opts);
}

/* Backwards-compatible list helpers used by the legacy root pages. They keep
 * the same signatures but are capped at one page of 100 rows. */

export async function getPublishedPosts(tag?: string, search?: string) {
  return (await getPublishedPostsPage({ tag, search })).items;
}

export async function getFAQs(tag?: string, search?: string) {
  return (await getFAQsPage({ tag, search })).items;
}

export async function getGuides(tag?: string, search?: string) {
  return (await getGuidesPage({ tag, search })).items;
}

export async function getTutorials(tag?: string, search?: string) {
  return (await getTutorialsPage({ tag, search })).items;
}

/**
 * Distinct published tags. Aggregated in Postgres instead of transferring
 * every post's tag array to Node and flattening it there.
 */
export async function getAllTags(): Promise<string[]> {
  const db = getDb();
  try {
    const rows = await db.$queryRaw<{ tag: string }[]>`
      SELECT DISTINCT unnest("tags") AS tag
      FROM "BlogPost"
      WHERE "status" = 'PUBLISHED' AND "publishedAt" <= NOW()
      ORDER BY tag
    `;
    return rows.map((row) => row.tag).filter(Boolean);
  } catch {
    return [];
  }
}
