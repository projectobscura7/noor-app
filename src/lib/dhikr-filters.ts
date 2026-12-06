import { DHIKR_TYPES, type DhikrType } from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';

export type DhikrGroups = Record<DhikrType, DhikrLibraryItem[]>;
export type DhikrTypeFilter = DhikrType | 'all';

export interface DhikrClientFilterOptions {
  favoritesOnly: boolean;
  featuredOnly: boolean;
  favorites: Record<string, unknown>;
}

export interface DhikrFilterState {
  language: string;
  type: DhikrTypeFilter;
  categoryId: string | null;
  favoritesOnly: boolean;
  featuredOnly: boolean;
}

export function emptyDhikrGroups(): DhikrGroups {
  return { audio: [], video: [], text: [] };
}

/** Apply filters that are fully represented in the already-fetched rows. */
export function applyDhikrClientFilters(
  groups: DhikrGroups,
  options: DhikrClientFilterOptions
): DhikrGroups {
  const keep = (item: DhikrLibraryItem) => {
    if (options.favoritesOnly && !options.favorites[item.id]) return false;
    if (options.featuredOnly && !item.featured) return false;
    return true;
  };

  return {
    audio: groups.audio.filter(keep),
    video: groups.video.filter(keep),
    text: groups.text.filter(keep),
  };
}

/** Keep only the selected media type, or all groups for `all`. */
export function selectDhikrTypes(
  groups: DhikrGroups,
  type: DhikrTypeFilter
): DhikrGroups {
  if (type === 'all') return groups;
  return {
    ...emptyDhikrGroups(),
    [type]: groups[type],
  } as DhikrGroups;
}

export function countDhikrTypes(groups: DhikrGroups): Record<DhikrType, number> {
  return Object.fromEntries(
    DHIKR_TYPES.map((type) => [type, groups[type].length])
  ) as Record<DhikrType, number>;
}

export function countDhikrItems(groups: DhikrGroups): number {
  return DHIKR_TYPES.reduce((total, type) => total + groups[type].length, 0);
}

export function hasActiveDhikrFilters(state: DhikrFilterState): boolean {
  return (
    state.language !== 'all' ||
    state.type !== 'all' ||
    state.categoryId !== null ||
    state.favoritesOnly ||
    state.featuredOnly
  );
}
