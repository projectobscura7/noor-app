import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

const h = vi.hoisted(() => ({
  values: { reading_plans: true, push_reminders: true } as Record<string, boolean>,
  getFeatureFlags: vi.fn(),
  clearFeatureFlagCache: vi.fn(),
  requireAdmin: vi.fn(() => null as unknown),
}));

vi.mock('@/lib/feature-flags-server', () => ({
  getFeatureFlags: h.getFeatureFlags,
  clearFeatureFlagCache: h.clearFeatureFlagCache,
}));

vi.mock('@/lib/api-helpers', () => ({
  requireAdmin: h.requireAdmin,
}));

import { GET as publicGet } from '@/app/api/features/route';
import { GET as adminGet, PATCH as adminPatch } from '@/app/api/admin/features/route';
import { db, isDbAvailable } from '@/lib/db';

const mockedDb = db as unknown as { featureFlag: { upsert: Mock } };
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

function patchRequest(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/admin/features', {
    method: 'PATCH',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  h.values = { reading_plans: true, push_reminders: true };
  h.getFeatureFlags.mockReset().mockImplementation(async () => h.values);
  h.clearFeatureFlagCache.mockClear();
  h.requireAdmin.mockReturnValue(null);
  mockedIsDbAvailable.mockResolvedValue(true);
  mockedDb.featureFlag.upsert.mockClear();
});

describe('GET /api/features', () => {
  it('returns the resolved flags with no-store', async () => {
    const res = await publicGet();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      flags: { reading_plans: true, push_reminders: true },
    });
  });
});

describe('GET /api/admin/features', () => {
  it('returns flag metadata for the admin UI', async () => {
    const res = await adminGet(
      new NextRequest('http://localhost:3000/api/admin/features')
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as { flags: Array<Record<string, unknown>> };
    expect(body.flags).toHaveLength(2);
    expect(body.flags[0]).toMatchObject({
      key: 'reading_plans',
      enabled: true,
      defaultEnabled: true,
      label: 'Reading plans',
    });
    expect(body.flags[1]).toMatchObject({ key: 'push_reminders' });
  });

  it('returns the admin denial when the session is missing', async () => {
    h.requireAdmin.mockReturnValue(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );

    const res = await adminGet(
      new NextRequest('http://localhost:3000/api/admin/features')
    );
    expect(res.status).toBe(401);
  });
});

describe('PATCH /api/admin/features', () => {
  it('upserts the flag, clears the cache and returns the new values', async () => {
    h.values = { reading_plans: true, push_reminders: false };

    const res = await adminPatch(
      patchRequest({ key: 'push_reminders', enabled: false })
    );

    expect(res.status).toBe(200);
    expect(mockedDb.featureFlag.upsert).toHaveBeenCalledWith({
      where: { key: 'push_reminders' },
      create: { key: 'push_reminders', enabled: false },
      update: { enabled: false },
    });
    expect(h.clearFeatureFlagCache).toHaveBeenCalledTimes(1);

    const body = (await res.json()) as {
      flags: Array<{ key: string; enabled: boolean }>;
    };
    expect(body.flags.find((flag) => flag.key === 'push_reminders')?.enabled).toBe(false);
  });

  it('rejects an unknown flag key', async () => {
    const res = await adminPatch(patchRequest({ key: 'not_a_flag', enabled: true }));

    expect(res.status).toBe(400);
    expect(mockedDb.featureFlag.upsert).not.toHaveBeenCalled();
  });

  it('rejects a malformed body', async () => {
    const res = await adminPatch(
      new NextRequest('http://localhost:3000/api/admin/features', {
        method: 'PATCH',
        body: '{bad json',
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res.status).toBe(400);
  });

  it('returns the admin denial when the session is missing', async () => {
    h.requireAdmin.mockReturnValue(
      NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    );
    expect((await adminPatch(patchRequest({ key: 'reading_plans', enabled: false }))).status).toBe(401);
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    expect(
      (await adminPatch(patchRequest({ key: 'reading_plans', enabled: false }))).status
    ).toBe(503);
  });
});
