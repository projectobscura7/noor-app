/**
 * Lazy seeder tests.
 *
 * The seeders are guarded by module-level flags, so each test imports a fresh
 * module instance. `@/lib/db` and the edition registry are replaced with
 * in-memory fakes; the static catalogs are the real ones, which keeps the
 * mapped payloads honest.
 */
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const h = vi.hoisted(() => {
  function model(): Record<'findUnique' | 'findMany' | 'createMany' | 'upsert' | 'deleteMany', Mock> {
    return {
      findUnique: vi.fn(async () => null),
      findMany: vi.fn(async () => [] as unknown[]),
      createMany: vi.fn(async () => ({ count: 0 })),
      upsert: vi.fn(async () => ({})),
      deleteMany: vi.fn(async () => ({ count: 0 })),
    };
  }
  const db = {
    appConfig: model(),
    ebook: model(),
    edition: model(),
    verseOfTheDay: model(),
    prayerMethod: model(),
    reciter: model(),
    tajweedRule: model(),
    islamicEvent: model(),
  };
  return { db, isDbAvailable: vi.fn(async () => true), registerEdition: vi.fn() };
});

vi.mock('@/lib/db', () => ({
  getDb: () => h.db,
  isDbAvailable: h.isDbAvailable,
}));

vi.mock('@/lib/quran-editions', () => ({
  registerEdition: h.registerEdition,
}));

import { STATIC_EBOOKS } from '@/lib/ebooks-static';
import { TRANSLATION_EDITIONS } from '@/data/translation-editions';
import { TAFSIR_EDITIONS } from '@/data/tafsir-editions';
import { PRAYER_METHODS } from '@/lib/prayer-times';
import { reciters } from '@/data/surahs';
import { TAJWEED_RULES } from '@/lib/quran-types';
import { ISLAMIC_EVENTS } from '@/lib/hijri-date';

async function load() {
  vi.resetModules();
  return import('@/lib/seed-helpers');
}

beforeEach(() => {
  vi.restoreAllMocks();
  for (const model of Object.values(h.db)) {
    model.findUnique.mockReset().mockResolvedValue(null);
    model.findMany.mockReset().mockResolvedValue([]);
    model.createMany.mockReset().mockResolvedValue({ count: 0 });
    model.upsert.mockReset().mockResolvedValue({});
    model.deleteMany.mockReset().mockResolvedValue({ count: 0 });
  }
  h.isDbAvailable.mockReset().mockResolvedValue(true);
  h.registerEdition.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('ensureCuratedEbooks', () => {
  it('inserts the catalog once, records the marker and flips the check', async () => {
    const seed = await load();
    expect(seed.curatedEbooksSeeded()).toBe(false);

    await seed.ensureCuratedEbooks();
    expect(h.db.ebook.createMany).toHaveBeenCalledTimes(1);
    const args = h.db.ebook.createMany.mock.calls[0][0];
    expect(args.data).toHaveLength(STATIC_EBOOKS.length);
    expect(args.skipDuplicates).toBe(true);
    expect(args.data[0]).toMatchObject({ source: 'curated', mimeType: 'application/pdf' });

    expect(h.db.appConfig.upsert).toHaveBeenCalledWith({
      where: { key: 'seed:curated-ebooks:v1' },
      create: { key: 'seed:curated-ebooks:v1', value: true, type: 'seed-marker', section: 'system' },
      update: { value: true },
    });
    expect(seed.curatedEbooksSeeded()).toBe(true);

    await seed.ensureCuratedEbooks();
    expect(h.db.ebook.createMany).toHaveBeenCalledTimes(1);
  });

  it('respects an existing persistent marker', async () => {
    h.db.appConfig.findUnique.mockResolvedValue({ key: 'seed:curated-ebooks:v1' });
    const seed = await load();

    await seed.ensureCuratedEbooks();
    expect(h.db.ebook.createMany).not.toHaveBeenCalled();
    expect(seed.curatedEbooksSeeded()).toBe(true);
  });

  it('does nothing while the database is unavailable', async () => {
    h.isDbAvailable.mockResolvedValue(false);
    const seed = await load();

    await seed.ensureCuratedEbooks();
    expect(h.db.ebook.createMany).not.toHaveBeenCalled();
    expect(seed.curatedEbooksSeeded()).toBe(false);
  });

  it('logs and retries after a failure', async () => {
    h.db.ebook.createMany.mockRejectedValueOnce(new Error('relation does not exist'));
    const seed = await load();

    await seed.ensureCuratedEbooks();
    expect(console.error).toHaveBeenCalled();
    expect(seed.curatedEbooksSeeded()).toBe(false);

    await seed.ensureCuratedEbooks();
    expect(h.db.ebook.createMany).toHaveBeenCalledTimes(2);
    expect(seed.curatedEbooksSeeded()).toBe(true);
  });
});

describe('ensureEditions', () => {
  it('seeds both catalogs and registers the DB rows', async () => {
    h.db.edition.findMany.mockResolvedValue([
      { id: 'en.sahih', kind: 'translation', name: 'Sahih', language: 'en' },
      { id: 'ar.muyassar', kind: 'tafsir', name: 'Muyassar', language: 'ar' },
    ]);
    const seed = await load();

    await seed.ensureEditions();

    const args = h.db.edition.createMany.mock.calls[0][0];
    expect(args.data).toHaveLength(TRANSLATION_EDITIONS.length + TAFSIR_EDITIONS.length);
    expect(args.skipDuplicates).toBe(true);
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:editions:v1' } })
    );
    expect(h.registerEdition).toHaveBeenCalledTimes(2);
    expect(h.registerEdition).toHaveBeenCalledWith({
      id: 'en.sahih',
      kind: 'translation',
      name: 'Sahih',
      language: 'en',
    });

    await seed.ensureEditions();
    expect(h.db.edition.createMany).toHaveBeenCalledTimes(1);
    expect(h.registerEdition).toHaveBeenCalledTimes(2);
  });

  it('skips the insert but still registers rows when the marker exists', async () => {
    h.db.appConfig.findUnique.mockResolvedValue({ key: 'seed:editions:v1' });
    h.db.edition.findMany.mockResolvedValue([
      { id: 'en.sahih', kind: 'translation', name: 'Sahih', language: 'en' },
    ]);
    const seed = await load();

    await seed.ensureEditions();
    expect(h.db.edition.createMany).not.toHaveBeenCalled();
    expect(h.registerEdition).toHaveBeenCalledTimes(1);
  });

  it('keeps the seeder retryable when registration fails', async () => {
    // First call sees no marker; the retry sees the marker written by the
    // (successful) insert half of the seeder.
    h.db.appConfig.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ key: 'seed:editions:v1' });
    h.db.edition.findMany.mockRejectedValue(new Error('db down'));
    const seed = await load();

    await seed.ensureEditions();
    expect(console.error).toHaveBeenCalled();

    await seed.ensureEditions();
    expect(h.db.edition.createMany).toHaveBeenCalledTimes(1);
  });
});

describe('ensureVersePool', () => {
  it('flattens every verse pool into deterministic ids', async () => {
    const seed = await load();
    await seed.ensureVersePool();

    const args = h.db.verseOfTheDay.createMany.mock.calls[0][0];
    expect(args.data.length).toBeGreaterThan(0);
    expect(args.skipDuplicates).toBe(true);
    for (const row of args.data) {
      expect(row.id).toMatch(/^votd-.+-\d+-\d+$/);
      expect(row.key).toBeTruthy();
      expect(row.surah).toBeGreaterThan(0);
      expect(row.ayah).toBeGreaterThan(0);
    }
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:verse-pool:v1' } })
    );
  });
});

describe('configuration catalogs', () => {
  it('seeds the prayer methods with their display order', async () => {
    const seed = await load();
    await seed.ensurePrayerMethods();

    const data = h.db.prayerMethod.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(PRAYER_METHODS.length);
    expect(data[0]).toMatchObject({ id: 'mwl', displayName: 'MWL', sortOrder: 0, isActive: true });
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:prayer-methods:v1' } })
    );
  });

  it('seeds the reciters', async () => {
    const seed = await load();
    await seed.ensureReciters();

    const data = h.db.reciter.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(reciters.length);
    expect(data[0]).toMatchObject({ id: reciters[0].id, isActive: true, sortOrder: 0 });
    expect(Array.isArray(data[0].quality)).toBe(true);
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:reciters:v1' } })
    );
  });

  it('seeds the tajweed rules', async () => {
    const seed = await load();
    await seed.ensureTajweedRules();

    const data = h.db.tajweedRule.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(Object.keys(TAJWEED_RULES).length);
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:tajweed-rules:v1' } })
    );
  });

  it('seeds the Islamic events and removes the obsolete Arafah row', async () => {
    const seed = await load();
    await seed.ensureIslamicEvents();

    const data = h.db.islamicEvent.createMany.mock.calls[0][0].data;
    expect(data).toHaveLength(Object.keys(ISLAMIC_EVENTS).length);
    expect(data.every((row: { id: string; nameAr: null }) => row.id.startsWith('event-') && row.nameAr === null)).toBe(true);
    expect(h.db.islamicEvent.deleteMany).toHaveBeenCalledWith({
      where: { id: 'event-12-8', name: 'Day of Arafah' },
    });
    expect(h.db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { key: 'seed:islamic-events:v1' } })
    );
  });
});
