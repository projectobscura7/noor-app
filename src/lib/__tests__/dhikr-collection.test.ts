import { describe, expect, it } from 'vitest';
import {
  collectionNameFields,
  dhikrCollectionSchema,
  toAdminDhikrCollection,
} from '@/lib/dhikr-collection';
import { normalizeDhikrCollectionName } from '@/lib/dhikr-config';

describe('Dhikr collection helpers', () => {
  it('normalizes names for uniqueness', () => {
    expect(normalizeDhikrCollectionName('  Morning   Adhkar ')).toBe('morning adhkar');
    expect(collectionNameFields('  Morning   Adhkar ')).toEqual({
      name: 'Morning Adhkar',
      normalizedName: 'morning adhkar',
    });
  });

  it('validates collection payloads', () => {
    expect(dhikrCollectionSchema.safeParse({ name: 'Morning' }).success).toBe(true);
    expect(dhikrCollectionSchema.safeParse({ name: '' }).success).toBe(false);
    expect(dhikrCollectionSchema.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
    expect(
      dhikrCollectionSchema.safeParse({ name: 'Morning', sortOrder: -1 }).success
    ).toBe(false);
  });

  it('maps admin rows with item counts', () => {
    const mapped = toAdminDhikrCollection({
      id: 'c1',
      name: 'Morning',
      description: null,
      sortOrder: 2,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      _count: { items: 3 },
    });
    expect(mapped.itemCount).toBe(3);
    expect(mapped.sortOrder).toBe(2);
  });
});
