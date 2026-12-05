import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  SEED_DHIKR_ITEMS,
  seedDhikrFallback,
  toPublicDhikrItem,
} from '@/lib/dhikr-content';
import { buildDhikrSearchText } from '@/lib/dhikr-search';

describe('Dhikr seed/fallback catalogue', () => {
  it('contains the seven bundled audio entries with existing files', () => {
    expect(SEED_DHIKR_ITEMS).toHaveLength(7);
    expect(new Set(SEED_DHIKR_ITEMS.map((item) => item.seedKey)).size).toBe(7);
    expect(SEED_DHIKR_ITEMS.every((item) => item.type === 'audio')).toBe(true);

    for (const item of SEED_DHIKR_ITEMS) {
      expect(item.arabic).toBeTruthy();
      expect(item.transliteration).toBeTruthy();
      expect(item.translation).toBeTruthy();
      expect(item.source).toBeTruthy();
      expect(item.mediaUrl).toBe(`/audio/dhikr/${item.seedKey}.mp3`);
      expect(existsSync(join(process.cwd(), 'public', item.mediaUrl!))).toBe(true);
    }
  });

  it('falls back to audio-only data and never leaks seed keys', () => {
    const response = seedDhikrFallback();
    expect(response.source).toBe('fallback');
    expect(response.audio).toHaveLength(7);
    expect(response.video).toEqual([]);
    expect(response.text).toEqual([]);
    expect(response.featured).toEqual([]);
    expect(response.collections).toEqual([]);
    expect(response.audio[0]).not.toHaveProperty('seedKey');
    expect(
      toPublicDhikrItem({
        ...SEED_DHIKR_ITEMS[0],
        featured: false,
        collections: [],
      })
    ).not.toHaveProperty('seedKey');
  });

  it('returns empty groups when a collection or featured filter is active', () => {
    const collection = seedDhikrFallback('', 'all', { collection: 'abc' });
    expect(collection.audio).toEqual([]);
    expect(collection.source).toBe('fallback');

    const featured = seedDhikrFallback('', 'all', { featuredOnly: true });
    expect(featured.audio).toEqual([]);
  });

  it('searches Arabic without harakat and filters by language', () => {
    const arabic = seedDhikrFallback('سبحان الله');
    expect(arabic.audio.map((item) => item.id)).toContain('dhikr_seed_subhanallah');
    expect(arabic.audio.length).toBeGreaterThan(0);

    const english = seedDhikrFallback('', 'en');
    expect(english.audio).toEqual([]);
    const arabicOnly = seedDhikrFallback('', 'ar');
    expect(arabicOnly.audio).toHaveLength(7);
  });

  it('builds a normalized search haystack', () => {
    expect(buildDhikrSearchText({ title: 'SubhanAllah', arabic: 'سُبْحَانَ اللَّهِ' })).toBe(
      'subhanallah سبحان الله'
    );
  });
});
