'use client';

import { Globe, Tag } from 'lucide-react';
import { FilterMenu, type FilterOption } from '@/components/noor/filter-menu';
import { getLanguageInfo } from '@/lib/book-languages';
import type { EbookCategoryFacet, EbookLanguageFacet } from '@/lib/ebook-types';
import { useT } from '@/lib/i18n';

export interface LibraryFilterBarProps {
  category: string;
  language: string;
  categories: EbookCategoryFacet[];
  languages: EbookLanguageFacet[];
  onCategoryChange: (category: string) => void;
  onLanguageChange: (language: string) => void;
}

/** Foldable category/language panels for the public Library. */
export function LibraryFilterBar({
  category,
  language,
  categories,
  languages,
  onCategoryChange,
  onLanguageChange,
}: LibraryFilterBarProps) {
  const t = useT();

  const categoryTotal = categories.reduce((sum, entry) => sum + entry.count, 0);
  const languageTotal = languages.reduce((sum, entry) => sum + entry.count, 0);

  const categoryOptions: FilterOption[] = [
    {
      value: 'All',
      label: t('books.allCategories'),
      count: categoryTotal,
    },
    ...categories.map((entry) => ({
      value: entry.name,
      label: entry.name,
      count: entry.count,
    })),
  ];
  if (category !== 'All' && !categories.some((entry) => entry.name === category)) {
    categoryOptions.push({ value: category, label: category, count: 0 });
  }

  const languageOptions: FilterOption[] = [
    {
      value: 'All',
      label: t('books.allLanguages'),
      count: languageTotal,
    },
    ...languages.map((entry) => ({
      value: entry.code,
      label: entry.nativeName,
      count: entry.count,
      icon: (
        <span className="text-[11px] opacity-80" aria-hidden="true">
          {entry.flag}
        </span>
      ),
    })),
  ];
  if (language !== 'All' && !languages.some((entry) => entry.code === language)) {
    const info = getLanguageInfo(language);
    languageOptions.push({
      value: language,
      label: info.nativeName,
      count: 0,
      icon: (
        <span className="text-[11px] opacity-80" aria-hidden="true">
          {info.flag}
        </span>
      ),
    });
  }

  return (
    <div
      className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      role="group"
      aria-label={t('books.filters')}
    >
      <FilterMenu
        label={t('books.categoryFilter')}
        icon={<Tag className="h-3.5 w-3.5 text-muted-foreground" />}
        value={category}
        options={categoryOptions}
        onChange={onCategoryChange}
        active={category !== 'All'}
      />
      <FilterMenu
        label={t('books.languageFilter')}
        icon={<Globe className="h-3.5 w-3.5 text-muted-foreground" />}
        value={language}
        options={languageOptions}
        onChange={onLanguageChange}
        active={language !== 'All'}
      />
    </div>
  );
}
