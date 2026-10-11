'use client';

import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  baseUrl: string;
  searchParams?: Record<string, string | undefined>;
}

export function Pagination({ currentPage, totalPages, baseUrl, searchParams = {} }: PaginationProps) {
  if (totalPages <= 1) return null;

  const createPageUrl = (page: number) => {
    const params = new URLSearchParams();
    Object.entries(searchParams).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    params.set('page', page.toString());
    return `${baseUrl}?${params.toString()}`;
  };

  const PreviousLink = currentPage === 1 ? (
    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground/30 pointer-events-none" aria-label="Previous page">
      <ChevronLeft className="w-4 h-4" />
      <span className="hidden sm:inline">Previous</span>
    </span>
  ) : (
    <Link
      href={createPageUrl(currentPage - 1)}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-foreground hover:text-emerald-400 hover:bg-white/5"
      aria-label="Previous page"
    >
      <ChevronLeft className="w-4 h-4" />
      <span className="hidden sm:inline">Previous</span>
    </Link>
  );

  const NextLink = currentPage === totalPages ? (
    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground/30 pointer-events-none" aria-label="Next page">
      <span className="hidden sm:inline">Next</span>
      <ChevronRight className="w-4 h-4" />
    </span>
  ) : (
    <Link
      href={createPageUrl(currentPage + 1)}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-foreground hover:text-emerald-400 hover:bg-white/5"
      aria-label="Next page"
    >
      <span className="hidden sm:inline">Next</span>
      <ChevronRight className="w-4 h-4" />
    </Link>
  );

  const pagesToShow = 5;
  let startPage = Math.max(1, currentPage - Math.floor(pagesToShow / 2));
  let endPage = Math.min(totalPages, startPage + pagesToShow - 1);
  
  if (endPage - startPage + 1 < pagesToShow) {
    startPage = Math.max(1, endPage - pagesToShow + 1);
  }

  return (
    <nav className="flex items-center gap-2" aria-label="Pagination">
      {PreviousLink}

      <div className="flex items-center gap-1" role="navigation" aria-label="Page numbers">
        {startPage > 1 && (
          <>
            <Link
              href={createPageUrl(1)}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                currentPage === 1
                  ? 'bg-emerald-500 text-emerald-950'
                  : 'text-foreground hover:text-emerald-400 hover:bg-white/5'
              }`}
              aria-label="Page 1"
            >
              1
            </Link>
            {startPage > 2 && (
              <span className="px-2 text-muted-foreground/50" aria-hidden="true">…</span>
            )}
          </>
        )}

        {Array.from({ length: endPage - startPage + 1 }, (_, i) => startPage + i).map((page) => (
          <Link
            key={page}
            href={createPageUrl(page)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              currentPage === page
                ? 'bg-emerald-500 text-emerald-950'
                : 'text-foreground hover:text-emerald-400 hover:bg-white/5'
            }`}
            aria-label={`Page ${page}`}
            aria-current={currentPage === page ? 'page' : undefined}
          >
            {page}
          </Link>
        ))}

        {endPage < totalPages && (
          <>
            {endPage < totalPages - 1 && (
              <span className="px-2 text-muted-foreground/50" aria-hidden="true">…</span>
            )}
            <Link
              href={createPageUrl(totalPages)}
              className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                currentPage === totalPages
                  ? 'bg-emerald-500 text-emerald-950'
                  : 'text-foreground hover:text-emerald-400 hover:bg-white/5'
              }`}
              aria-label={`Page ${totalPages}`}
            >
              {totalPages}
            </Link>
          </>
        )}
      </div>

      {NextLink}
    </nav>
  );
}