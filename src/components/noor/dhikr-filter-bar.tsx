'use client';

import type { ReactNode } from 'react';
import {
  BookOpen,
  ChevronDown,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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

interface FilterOption {
  value: string;
  label: string;
  count?: number;
  icon?: ReactNode;
}

interface FilterMenuProps {
  label: string;
  icon: ReactNode;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  active: boolean;
}

function FilterMenu({ label, icon, value, options, onChange, active }: FilterMenuProps) {
  const selected = options.find((option) => option.value === value) ?? options[0];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={cn(
            'h-11 shrink-0 gap-1.5 px-3 text-xs touch-target',
            active && 'border-primary/40 bg-primary/5 text-foreground'
          )}
          aria-label={`${label}: ${selected?.label ?? ''}`}
        >
          {icon}
          <span className="max-w-[9rem] truncate font-medium">{selected?.label}</span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        sideOffset={6}
        className="max-h-[60dvh] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto p-1.5"
      >
        <DropdownMenuLabel className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {label}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={value} onValueChange={onChange} aria-label={label}>
          {options.map((option) => (
            <DropdownMenuRadioItem
              key={option.value}
              value={option.value}
              className="min-h-11 touch-target gap-2 pl-8 pr-2 text-sm"
            >
              {option.icon}
              <span className="min-w-0 flex-1 truncate">{option.label}</span>
              {option.count !== undefined && (
                <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                  {option.count}
                </span>
              )}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
