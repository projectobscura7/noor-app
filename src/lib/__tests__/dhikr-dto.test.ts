import { describe, expect, it } from 'vitest';
import { mapDhikrContentRow, toAdminDhikrItem } from '@/lib/dhikr-dto';

const row = {
  id: 'dhikr-1',
  seedKey: null,
  type: 'audio' as const,
  title: 'Morning Dhikr',
  description: 'Short description',
  language: 'en',
  arabic: null,
  transliteration: null,
  translation: 'Translation',
  source: 'Source',
  body: null,
  mediaUrl: null,
  mediaKey: 'audio/file.mp3',
  mimeType: 'audio/mpeg',
  mediaSize: 100,
  featured: true,
  featuredOrder: 2,
  published: true,
  sortOrder: 4,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-02T00:00:00.000Z'),
  collections: [{ id: 'c1', name: 'Morning' }],
};

describe('Dhikr DTO mapping', () => {
  it('maps a managed upload to the range-safe media URL', () => {
    const mapped = mapDhikrContentRow(row);
    expect(mapped.mediaUrl).toMatch(/^\/api\/dhikr\/media\/dhikr-1\?v=\d+$/);
    expect(mapped.featured).toBe(true);
    expect(mapped.collections).toEqual([{ id: 'c1', name: 'Morning' }]);
    expect(mapped).not.toHaveProperty('mediaKey');
    expect(mapped).not.toHaveProperty('searchText');
    expect(mapped).not.toHaveProperty('seedKey');
  });

  it('versions managed media URLs so replacements invalidate caches', () => {
    const first = mapDhikrContentRow(row);
    const second = mapDhikrContentRow({
      ...row,
      updatedAt: new Date('2026-02-01T00:00:00.000Z'),
    });
    expect(first.mediaUrl).not.toBe(second.mediaUrl);
  });

  it('falls back to a static media URL and defaults collections', () => {
    const mapped = mapDhikrContentRow({
      ...row,
      mediaKey: null,
      mediaUrl: '/audio/dhikr/test.mp3',
      collections: undefined,
    });
    expect(mapped.mediaUrl).toBe('/audio/dhikr/test.mp3');
    expect(mapped.collections).toEqual([]);
  });

  it('builds the admin DTO from the same base plus management fields', () => {
    const mapped = toAdminDhikrItem(row);
    expect(mapped.seedKey).toBeNull();
    expect(mapped.mimeType).toBe('audio/mpeg');
    expect(mapped.mediaSize).toBe(100);
    expect(mapped.published).toBe(true);
    expect(mapped.sortOrder).toBe(4);
    expect(mapped.featuredOrder).toBe(2);
    expect(mapped.mediaUrl).toMatch(/^\/api\/dhikr\/media\/dhikr-1\?v=\d+$/);
  });
});
