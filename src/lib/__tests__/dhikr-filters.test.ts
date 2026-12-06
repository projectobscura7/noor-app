import { describe, expect, it } from 'vitest';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import {
  applyDhikrClientFilters,
  countDhikrItems,
  countDhikrTypes,
  emptyDhikrGroups,
  hasActiveDhikrFilters,
  selectDhikrTypes,
  type DhikrGroups,
} from '@/lib/dhikr-filters';

function item(id: string, featured = false): DhikrLibraryItem {
  return {
    id,
    type: 'audio',
    title: id,
    description: null,
    language: 'ar',
    arabic: null,
    transliteration: null,
    translation: null,
    source: null,
    body: null,
    mediaUrl: null,
    featured,
    collections: [],
  };
}

function groups(): DhikrGroups {
  return {
    audio: [item('a1'), item('a2', true)],
    video: [item('v1', true)],
    text: [item('t1')],
  };
}

describe('Dhikr client filters', () => {
  it('combines favorites and featured filters', () => {
    const filtered = applyDhikrClientFilters(groups(), {
      favoritesOnly: true,
      featuredOnly: true,
      favorites: { a2: '2026-12-06', t1: '2026-12-06' },
    });

    expect(filtered.audio.map((entry) => entry.id)).toEqual(['a2']);
    expect(filtered.video).toEqual([]);
    expect(filtered.text).toEqual([]);
  });

  it('selects one type or keeps all groups', () => {
    expect(selectDhikrTypes(groups(), 'all')).toEqual(groups());
    const onlyVideo = selectDhikrTypes(groups(), 'video');
    expect(onlyVideo.audio).toEqual([]);
    expect(onlyVideo.video.map((entry) => entry.id)).toEqual(['v1']);
    expect(onlyVideo.text).toEqual([]);
  });

  it('counts items and groups', () => {
    expect(countDhikrTypes(groups())).toEqual({ audio: 2, video: 1, text: 1 });
    expect(countDhikrItems(groups())).toBe(4);
    expect(countDhikrItems(emptyDhikrGroups())).toBe(0);
  });

  it('detects active filters without treating search as one', () => {
    expect(
      hasActiveDhikrFilters({
        language: 'all',
        type: 'all',
        categoryId: null,
        favoritesOnly: false,
        featuredOnly: false,
      })
    ).toBe(false);
    expect(
      hasActiveDhikrFilters({
        language: 'en',
        type: 'all',
        categoryId: null,
        favoritesOnly: false,
        featuredOnly: false,
      })
    ).toBe(true);
    expect(
      hasActiveDhikrFilters({
        language: 'all',
        type: 'text',
        categoryId: null,
        favoritesOnly: false,
        featuredOnly: false,
      })
    ).toBe(true);
    expect(
      hasActiveDhikrFilters({
        language: 'all',
        type: 'all',
        categoryId: 'c1',
        favoritesOnly: false,
        featuredOnly: false,
      })
    ).toBe(true);
    expect(
      hasActiveDhikrFilters({
        language: 'all',
        type: 'all',
        categoryId: null,
        favoritesOnly: false,
        featuredOnly: true,
      })
    ).toBe(true);
  });
});
