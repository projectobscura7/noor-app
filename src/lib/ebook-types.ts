/**
 * Client-safe ebook catalog types and query helpers.
 * Keep this file free of Prisma imports so client components can use it.
 */

export const EBOOK_SORTS = ['newest', 'title', 'downloads'] as const;
export type EbookSort = (typeof EBOOK_SORTS)[number];

export interface Ebook {
  id: string;
  title: string;
  author: string;
  description: string;
  content: string;
  coverUrl: string;
  coverGradient?: string;
  fileUrl: string;
  fileName: string;
  fileSize: number;
  mimeType?: string;
  category: string;
  pages: number;
  language: string;
  languageCode?: string;
  isFeatured: boolean;
  downloads: number;
  createdAt?: string | null;
  hasContent?: boolean;
}

export interface EbookCategoryFacet {
  name: string;
  count: number;
}

export interface EbookLanguageFacet {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  count: number;
}

export interface EbookListResponse {
  ebooks: Ebook[];
  categories: EbookCategoryFacet[];
  languages: EbookLanguageFacet[];
  featured: Ebook[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface EbookFilters {
  search: string;
  category: string;
  language: string;
  sort: EbookSort;
}

export function isEbookSort(value: string | null | undefined): value is EbookSort {
  return value !== null && value !== undefined && EBOOK_SORTS.includes(value as EbookSort);
}

/** Build the public catalog query string for a page starting at `offset`. */
export function buildEbookQueryString(
  filters: Partial<EbookFilters>,
  offset = 0
): string {
  const params = new URLSearchParams();
  const search = filters.search?.trim();
  if (search) params.set('search', search);
  if (filters.category && filters.category !== 'All') params.set('category', filters.category);
  if (filters.language && filters.language !== 'All') params.set('language', filters.language);
  if (filters.sort) params.set('sort', filters.sort);
  if (offset > 0) params.set('offset', String(offset));
  return params.toString();
}
