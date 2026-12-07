'use client';

import {
  BookOpen,
  Globe,
  Headphones,
  Heart,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Video,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FilterMenu, type FilterOption } from '@/components/noor/filter-menu';
import {
  DHIKR_LANGUAGES,
  DHIKR_LANGUAGE_LABEL_KEYS,
  DHIKR_TYPE_LABEL_KEYS,
  DHIKR_TYPES,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import type { DhikrCollectionSummary } from '@/lib/dhikr-content';
import type { DhikrTypeFilter } from '@/lib/dhikr-filters';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const TYPE_ICONS: Record<DhikrType, typeof Headphones> = {
  audio: Headphones,
  video: Video,
  text: BookOpen,
};

export interface DhikrFilterBarProps {
  language: DhikrLanguage | 'all';
  type: DhikrTypeFilter;
  category: { id: string; name: string } | null;
  collections: DhikrCollectionSummary[];
  typeCounts: Record<DhikrType, number>;
  favoritesCount: number;
  featuredCount: number;
  favoritesOnly: boolean;
  featuredOnly: boolean;
  active: boolean;
  onLanguageChange: (language: DhikrLanguage | 'all') => void;
  onTypeChange: (type: DhikrTypeFilter) => void;
  onCategoryChange: (category: { id: string; name: string } | null) => void;
  onFavoritesOnlyChange: (value: boolean) => void;
  onFeaturedOnlyChange: (value: boolean) => void;
  onClear: () => void;
}

export function DhikrFilterBar({
  language,
  type,
  category,
  collections,
  typeCounts,
  favoritesCount,
  featuredCount,
  favoritesOnly,
  featuredOnly,
  active,
  onLanguageChange,
  onTypeChange,
  onCategoryChange,
  onFavoritesOnlyChange,
  onFeaturedOnlyChange,
  onClear,
}: DhikrFilterBarProps) {
  const t = useT();

  const languageOptions: FilterOption[] = [
    { value: 'all', label: t('dhikr.allLanguages') },
    ...DHIKR_LANGUAGES.map((code) => ({
      value: code,
      label: t(DHIKR_LANGUAGE_LABEL_KEYS[code]),
    })),
  ];

  const typeOptions: FilterOption[] = [
    {
      value: 'all',
      label: t('dhikr.allTypes'),
      count: DHIKR_TYPES.reduce((total, entry) => total + typeCounts[entry], 0),
    },
    ...DHIKR_TYPES.map((entry) => {
      const Icon = TYPE_ICONS[entry];
      return {
        value: entry,
        label: t(DHIKR_TYPE_LABEL_KEYS[entry]),
        count: typeCounts[entry],
        icon: <Icon className="h-3.5 w-3.5" />,
      };
    }),
  ];

  const categoryOptions: FilterOption[] = [
    { value: 'all', label: t('dhikr.allCategories') },
    ...collections.map((entry) => ({
      value: entry.id,
      label: entry.name,
      count: entry.itemCount,
    })),
  ];
  if (category && !categoryOptions.some((option) => option.value === category.id)) {
    categoryOptions.push({ value: category.id, label: category.name, count: 0 });
  }

  const handleCategoryChange = (value: string) => {
    if (value === 'all') {
      onCategoryChange(null);
      return;
    }
    const selected = collections.find((entry) => entry.id === value);
    if (selected) {
      onCategoryChange({ id: selected.id, name: selected.name });
    } else if (category?.id === value) {
      onCategoryChange(category);
    }
  };

  return (
    <div
      className="mb-3 flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      role="group"
      aria-label={t('dhikr.filters')}
    >
      <FilterMenu
        label={t('dhikr.languageFilter')}
        icon={<Globe className="h-3.5 w-3.5 text-muted-foreground" />}
        value={language}
        options={languageOptions}
        onChange={(value) => onLanguageChange(value as DhikrLanguage | 'all')}
        active={language !== 'all'}
      />
      <FilterMenu
        label={t('dhikr.typeFilter')}
        icon={<SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />}
        value={type}
        options={typeOptions}
        onChange={(value) => onTypeChange(value as DhikrTypeFilter)}
        active={type !== 'all'}
      />
      {(collections.length > 0 || category) && (
        <FilterMenu
          label={t('dhikr.categoryFilter')}
          icon={<Tag className="h-3.5 w-3.5 text-muted-foreground" />}
          value={category?.id ?? 'all'}
          options={categoryOptions}
          onChange={handleCategoryChange}
          active={category !== null}
        />
      )}
      {(favoritesCount > 0 || favoritesOnly) && (
        <Button
          type="button"
          size="sm"
          variant={favoritesOnly ? 'default' : 'outline'}
          className="h-11 shrink-0 gap-1.5 px-3 text-xs touch-target"
          aria-label={`${t('dhikr.favorites')} (${favoritesCount})`}
          aria-pressed={favoritesOnly}
          onClick={() => onFavoritesOnlyChange(!favoritesOnly)}
        >
          <Heart className={cn('h-3.5 w-3.5', favoritesOnly && 'fill-current')} />
          {t('dhikr.favorites')}
          <span className="text-[10px] tabular-nums opacity-70">{favoritesCount}</span>
        </Button>
      )}
      {(featuredCount > 0 || featuredOnly) && (
        <Button
          type="button"
          size="sm"
          variant={featuredOnly ? 'default' : 'outline'}
          className="h-11 shrink-0 gap-1.5 px-3 text-xs touch-target"
          aria-label={`${t('dhikr.featured')} (${featuredCount})`}
          aria-pressed={featuredOnly}
          onClick={() => onFeaturedOnlyChange(!featuredOnly)}
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t('dhikr.featured')}
          <span className="text-[10px] tabular-nums opacity-70">{featuredCount}</span>
        </Button>
      )}
      {active && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-11 w-11 shrink-0 text-muted-foreground touch-target"
          aria-label={t('dhikr.clearFilters')}
          title={t('dhikr.clearFilters')}
          onClick={onClear}
        >
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
