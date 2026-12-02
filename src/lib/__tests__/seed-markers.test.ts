import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('@/app/api/__tests__/test-db-mock');
  return createDbMock();
});

interface SeedDb {
  appConfig: { findUnique: ReturnType<typeof vi.fn>; upsert: ReturnType<typeof vi.fn> };
  prayerMethod: { createMany: ReturnType<typeof vi.fn> };
}

async function freshSeedHelpers() {
  // Reset the in-process `seeded` flags and the db mock together, so the
  // dynamically imported seeder and the assertions share the same instance.
  vi.resetModules();
  const dbModule = await import('@/lib/db');
  const seedHelpers = await import('@/lib/seed-helpers');
  const db = dbModule.db as unknown as SeedDb;
  vi.mocked(dbModule.isDbAvailable).mockResolvedValue(true);
  db.appConfig.findUnique.mockResolvedValue(null);
  db.appConfig.upsert.mockResolvedValue({});
  db.prayerMethod.createMany.mockResolvedValue({ count: 1 });
  return { db, seedHelpers };
}

describe('persistent seed markers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('does not resurrect deleted rows when the marker already exists', async () => {
    const { db, seedHelpers } = await freshSeedHelpers();
    db.appConfig.findUnique.mockResolvedValue({ key: 'seed:prayer-methods:v1' });

    await seedHelpers.ensurePrayerMethods();

    expect(db.prayerMethod.createMany).not.toHaveBeenCalled();
    expect(db.appConfig.upsert).not.toHaveBeenCalled();
  });

  it('seeds once and writes the marker when it is absent', async () => {
    const { db, seedHelpers } = await freshSeedHelpers();

    await seedHelpers.ensurePrayerMethods();

    expect(db.prayerMethod.createMany).toHaveBeenCalledTimes(1);
    expect(db.appConfig.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { key: 'seed:prayer-methods:v1' },
        create: expect.objectContaining({ key: 'seed:prayer-methods:v1', value: true }),
      })
    );
  });
});
