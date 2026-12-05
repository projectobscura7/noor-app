import { describe, expect, it } from 'vitest';
import {
  mergeDhikrFavorites,
  mergeDhikrProgress,
} from '@/lib/dhikr-user-sync';
import type { DhikrProgressEntry } from '@/stores/useDhikrStore';

const early = '2026-01-01T00:00:00.000Z';
const late = '2026-02-01T00:00:00.000Z';

describe('Dhikr favorites merge', () => {
  it('uploads local-only favorites and adopts remote ones', () => {
    const result = mergeDhikrFavorites({
      favorites: { local: early },
      pendingAdds: ['local'],
      pendingDeletes: [],
      syncedIds: [],
      remote: [{ contentId: 'remote', createdAt: late }],
    });

    expect(result.favorites).toEqual({ local: early, remote: late });
    expect(result.toUpload).toEqual(['local']);
    expect(result.toDelete).toEqual([]);
  });

  it('does not resurrect a favorite deleted offline', () => {
    const result = mergeDhikrFavorites({
      favorites: {},
      pendingAdds: [],
      pendingDeletes: ['gone'],
      syncedIds: ['gone'],
      remote: [{ contentId: 'gone', createdAt: early }],
    });

    expect(result.favorites).toEqual({});
    expect(result.toDelete).toEqual(['gone']);
    expect(result.toUpload).toEqual([]);
  });

  it('drops a favorite removed on another device unless re-added locally', () => {
    const removed = mergeDhikrFavorites({
      favorites: { gone: early },
      pendingAdds: [],
      pendingDeletes: [],
      syncedIds: ['gone'],
      remote: [],
    });
    expect(removed.favorites).toEqual({});

    const reAdded = mergeDhikrFavorites({
      favorites: { gone: late },
      pendingAdds: ['gone'],
      pendingDeletes: [],
      syncedIds: ['gone'],
      remote: [],
    });
    expect(reAdded.favorites).toEqual({ gone: late });
    expect(reAdded.toUpload).toEqual(['gone']);
  });
});

describe('Dhikr progress merge', () => {
  const local: Record<string, DhikrProgressEntry> = {
    newer: { positionSec: 50, durationSec: 100, updatedAt: late },
    older: { positionSec: 10, durationSec: 100, updatedAt: early },
    localOnly: { positionSec: 20, durationSec: 80, updatedAt: early },
  };

  it('keeps the newest entry and only uploads newer locals', () => {
    const result = mergeDhikrProgress({
      local,
      remote: [
        { contentId: 'newer', positionSec: 5, durationSec: 100, updatedAt: early },
        { contentId: 'older', positionSec: 70, durationSec: 100, updatedAt: late },
        { contentId: 'remoteOnly', positionSec: 30, durationSec: 60, updatedAt: early },
      ],
    });

    expect(result.progress.newer.positionSec).toBe(50);
    expect(result.progress.older.positionSec).toBe(70);
    expect(result.progress.localOnly.positionSec).toBe(20);
    expect(result.progress.remoteOnly.positionSec).toBe(30);
    expect(result.toUpload.map((entry) => entry.contentId).sort()).toEqual([
      'localOnly',
      'newer',
    ]);
  });

  it('lets the remote win ties', () => {
    const result = mergeDhikrProgress({
      local: {
        tie: { positionSec: 40, durationSec: 100, updatedAt: early },
      },
      remote: [
        { contentId: 'tie', positionSec: 12, durationSec: 100, updatedAt: early },
      ],
    });
    expect(result.progress.tie.positionSec).toBe(12);
    expect(result.toUpload).toEqual([]);
  });
});
