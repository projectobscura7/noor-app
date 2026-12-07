import type { Prisma } from '@prisma/client';
import {
  getLanguageInfo,
  knownLanguageValues,
  languageFilterValues,
  normalizeLanguage,
} from '@/lib/book-languages';
import type {
  Ebook,
  EbookCategoryFacet,
  EbookLanguageFacet,
  EbookSort,
} from '@/lib/ebook-types';

export const EBOOK_PAGE_SIZE = 24;
export const EBOOK_MAX_PAGE_SIZE = 60;
export const FEATURED_LIMIT = 20;

export interface EbookCatalogFilters {
  search: string;
  category: string | null;
  language: string | null;
  featured: boolean;
}

/** Build the Prisma where clause for the public catalog filters. */
export function buildEbookWhere(
  filters: EbookCatalogFilters
): Prisma.EbookWhereInput {
  const clauses: Prisma.EbookWhereInput[] = [];

  if (filters.search) {
    clauses.push({
      OR: [
        { title: { contains: filters.search, mode: 'insensitive' } },
        { author: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ],
    });
  }

  if (filters.category) {
    clauses.push({
      category: { equals: filters.category, mode: 'insensitive' },
    });
  }

  if (filters.language) {
    if (filters.language === 'other') {
      const known = knownLanguageValues();
      clauses.push({
        NOT: {
          OR: known.map((value) => ({
            language: { equals: value, mode: 'insensitive' as const },
          })),
        },
      });
    } else {
      const values = languageFilterValues(filters.language);
      if (values.length > 0) {
        clauses.push({
          OR: values.map((value) => ({
            language: { equals: value, mode: 'insensitive' as const },
          })),
        });
      }
    }
  }

  if (filters.featured) {
    clauses.push({ featured: true });
  }

  return clauses.length > 0 ? { AND: clauses } : {};
}

export function ebookOrderBy(
  sort: EbookSort
): Prisma.EbookOrderByWithRelationInput[] {
  switch (sort) {
    case 'title':
      return [{ title: 'asc' }, { id: 'asc' }];
    case 'downloads':
      return [{ downloads: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }];
    case 'newest':
    default:
      return [{ createdAt: 'desc' }, { id: 'asc' }];
  }
}

export const EBOOK_PUBLIC_SELECT = {
  id: true,
  title: true,
  author: true,
  description: true,
  content: true,
  category: true,
  language: true,
  pages: true,
  fileName: true,
  fileUrl: true,
  fileSize: true,
  mimeType: true,
  coverUrl: true,
  featured: true,
  downloads: true,
  createdAt: true,
} as const;

export type EbookPublicRow = Prisma.EbookGetPayload<{
  select: typeof EBOOK_PUBLIC_SELECT;
}>;

export function serializeEbook(row: EbookPublicRow): Ebook {
  const content = row.content || '';
  const language = row.language || 'en';

  return {
    id: row.id,
    title: row.title,
    author: row.author || '',
    description: row.description || '',
    content,
    coverUrl: row.coverUrl || '',
    fileUrl: row.fileUrl || '',
    fileName: row.fileName || '',
    fileSize: row.fileSize || 0,
    mimeType: row.mimeType || 'application/pdf',
    category: row.category || 'General',
    pages: row.pages || 0,
    language,
    languageCode: normalizeLanguage(language),
    isFeatured: row.featured ?? false,
    downloads: row.downloads ?? 0,
    createdAt: row.createdAt ? row.createdAt.toISOString() : null,
    hasContent: content.trim().length > 0,
  };
}

/** Merge case-variant category rows into one facet per trimmed, lowercased name. */
export function mergeCategoryFacets(
  rows: { category: string; _count: { _all: number } }[]
): EbookCategoryFacet[] {
  const facets = new Map<string, EbookCategoryFacet>();
  for (const row of rows) {
    const name = (row.category || 'General').trim() || 'General';
    const key = name.toLowerCase();
    const existing = facets.get(key);
    if (existing) {
      existing.count += row._count._all;
    } else {
      facets.set(key, { name, count: row._count._all });
    }
  }
  return [...facets.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Merge legacy language strings by their normalized code. */
export function mergeLanguageFacets(
  rows: { language: string; _count: { _all: number } }[]
): EbookLanguageFacet[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const code = normalizeLanguage(row.language);
    counts.set(code, (counts.get(code) || 0) + row._count._all);
  }

  return [...counts.entries()]
    .map(([code, count]) => ({ ...getLanguageInfo(code), count }))
    .sort((a, b) => {
      if (a.code === 'en') return -1;
      if (b.code === 'en') return 1;
      return a.name.localeCompare(b.name);
    });
}
