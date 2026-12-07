'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { buildEbookQueryString, type Ebook, type EbookListResponse, type EbookSort } from '@/lib/ebook-types';
import { useDebouncedValue } from '@/hooks/use-debounced-value';

export interface EbookLibraryFilters {
  search: string;
  category: string;
  language: string;
  sort: EbookSort;
}

export function useEbookLibrary(filters: EbookLibraryFilters) {
  const debouncedSearch = useDebouncedValue(filters.search.trim(), 300);
  const query = useInfiniteQuery({
    queryKey: [
      'ebook-library',
      debouncedSearch,
      filters.category,
      filters.language,
      filters.sort,
    ],
    queryFn: async ({ pageParam, signal }): Promise<EbookListResponse> => {
      const params = buildEbookQueryString(
        {
          search: debouncedSearch,
          category: filters.category,
          language: filters.language,
          sort: filters.sort,
        },
        pageParam
      );
      const response = await fetch(`/api/ebooks${params ? `?${params}` : ''}`, {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || 'Failed to load the library');
      }
      return (await response.json()) as EbookListResponse;
    },
    initialPageParam: 0,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? lastPage.offset + lastPage.ebooks.length : undefined,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const pages = query.data?.pages ?? [];
  const firstPage = pages[0];

  const byId = new Map<string, Ebook>();
  for (const page of pages) {
    for (const ebook of page.ebooks) byId.set(ebook.id, ebook);
  }

  return {
    ...query,
    debouncedSearch,
    ebooks: [...byId.values()],
    featured: firstPage?.featured ?? [],
    categories: firstPage?.categories ?? [],
    languages: firstPage?.languages ?? [],
    total: firstPage?.total ?? 0,
  };
}
