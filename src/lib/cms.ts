import type { Prisma } from '@prisma/client';
import { getDb } from '@/lib/db';

/**
 * Shared CMS data access for the public content pages (blog, FAQ, guides,
 * tutorials). Moved out of the legacy top-level page files so that page
 * modules only export Next.js page keys (metadata, default, …) — Next's
 * generated route types reject extra exports from page files.
 *
 * All functions mirror the previous behavior: published content only,
 * publishedAt <= now, and an empty array instead of throwing when the DB
 * is unavailable.
 */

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

export async function getPublishedPosts(tag?: string, search?: string) {
  const db = getDb();
  try {
    return await db.blogPost.findMany({
      where: buildWhere(tag, search),
      orderBy: { publishedAt: 'desc' },
      select: LIST_SELECT,
    });
  } catch {
    return [];
  }
}

export async function getFAQs(tag?: string, search?: string) {
  const db = getDb();
  try {
    return await db.blogPost.findMany({
      where: buildWhere(tag, search),
      orderBy: { publishedAt: 'desc' },
      select: LIST_WITH_CONTENT_SELECT,
    });
  } catch {
    return [];
  }
}

export async function getGuides(tag?: string, search?: string) {
  const db = getDb();
  try {
    return await db.blogPost.findMany({
      where: buildWhere(tag, search),
      orderBy: { publishedAt: 'desc' },
      select: LIST_SELECT,
    });
  } catch {
    return [];
  }
}

export async function getTutorials(tag?: string, search?: string) {
  const db = getDb();
  try {
    return await db.blogPost.findMany({
      where: buildWhere(tag, search),
      orderBy: { publishedAt: 'desc' },
      select: LIST_SELECT,
    });
  } catch {
    return [];
  }
}

export async function getAllTags() {
  const db = getDb();
  try {
    const posts = await db.blogPost.findMany({
      where: {
        status: 'PUBLISHED',
        publishedAt: { lte: new Date() },
      },
      select: { tags: true },
    });
    const allTags = new Set<string>();
    posts.forEach((post) => post.tags.forEach((tag) => allTags.add(tag)));
    return Array.from(allTags).sort();
  } catch {
    return [];
  }
}
