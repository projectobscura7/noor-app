import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

const featureEnabled = vi.hoisted(() => ({ value: true }));
vi.mock('@/lib/feature-flags-server', () => ({
  isFeatureEnabled: vi.fn(async () => featureEnabled.value),
}));

import { GET, PUT } from '@/app/api/reading-plan/route';
import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';

const mockedDb = db as unknown as {
  readingPlan: { findUnique: Mock; upsert: Mock };
};
const mockedUserId = vi.mocked(getSessionUserId);
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

const STORED_ROW = {
  planDays: 30,
  startedAt: new Date('2026-12-01T00:00:00.000Z'),
  updatedAt: new Date('2026-12-02T00:00:00.000Z'),
  endedAt: null as Date | null,
  completedDays: [2, 1],
};

const VALID_BODY = {
  planDays: 30,
  startedAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-02T00:00:00.000Z',
  endedAt: null,
  completedDays: [1, 2],
};

function putJson(body: unknown): NextRequest {
  return new NextRequest('http://localhost:3000/api/reading-plan', {
    method: 'PUT',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  mockedUserId.mockResolvedValue('user-1');
  mockedIsDbAvailable.mockResolvedValue(true);
  featureEnabled.value = true;
  mockedDb.readingPlan.findUnique.mockResolvedValue(null);
  mockedDb.readingPlan.upsert.mockClear();
});

describe('GET /api/reading-plan', () => {
  it('requires a signed-in user', async () => {
    mockedUserId.mockResolvedValue(null);

    const res = await GET();

    expect(res.status).toBe(401);
    expect(mockedDb.readingPlan.findUnique).not.toHaveBeenCalled();
  });

  it('returns the serialized plan with sorted days and no-store', async () => {
    mockedDb.readingPlan.findUnique.mockResolvedValue(STORED_ROW);

    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      plan: {
        planDays: 30,
        startedAt: '2026-12-01T00:00:00.000Z',
        updatedAt: '2026-12-02T00:00:00.000Z',
        endedAt: null,
        completedDays: [1, 2],
      },
    });
    expect(mockedDb.readingPlan.findUnique).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
  });

  it('returns null when the account has no plan', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ plan: null });
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    expect((await GET()).status).toBe(503);
  });

  it('returns 503 when the reading_plans feature flag is off', async () => {
    featureEnabled.value = false;
    const res = await GET();
    expect(res.status).toBe(503);
    expect(mockedDb.readingPlan.findUnique).not.toHaveBeenCalled();
  });
});

describe('PUT /api/reading-plan', () => {
  it('requires a signed-in user', async () => {
    mockedUserId.mockResolvedValue(null);

    const res = await PUT(putJson(VALID_BODY));

    expect(res.status).toBe(401);
    expect(mockedDb.readingPlan.upsert).not.toHaveBeenCalled();
  });

  it('upserts the plan for the caller and returns it', async () => {
    const res = await PUT(putJson(VALID_BODY));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ plan: VALID_BODY });
    expect(mockedDb.readingPlan.upsert).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
      create: {
        userId: 'user-1',
        planDays: 30,
        startedAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-02T00:00:00.000Z'),
        endedAt: null,
        completedDays: [1, 2],
      },
      update: {
        planDays: 30,
        startedAt: new Date('2026-12-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-02T00:00:00.000Z'),
        endedAt: null,
        completedDays: [1, 2],
      },
    });
  });

  it('accepts an ended plan', async () => {
    const res = await PUT(
      putJson({ ...VALID_BODY, endedAt: '2026-12-03T00:00:00.000Z' })
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      plan: { endedAt: '2026-12-03T00:00:00.000Z' },
    });
  });

  it('rejects completed days outside the plan length', async () => {
    const res = await PUT(putJson({ ...VALID_BODY, completedDays: [1, 31] }));

    expect(res.status).toBe(400);
    expect(mockedDb.readingPlan.upsert).not.toHaveBeenCalled();
  });

  it('rejects a malformed body', async () => {
    const res = await PUT(
      new NextRequest('http://localhost:3000/api/reading-plan', {
        method: 'PUT',
        body: '{bad json',
        headers: { 'content-type': 'application/json' },
      })
    );

    expect(res.status).toBe(400);
    expect(mockedDb.readingPlan.upsert).not.toHaveBeenCalled();
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    expect((await PUT(putJson(VALID_BODY))).status).toBe(503);
  });

  it('returns 503 when the reading_plans feature flag is off', async () => {
    featureEnabled.value = false;
    const res = await PUT(putJson(VALID_BODY));
    expect(res.status).toBe(503);
    expect(mockedDb.readingPlan.upsert).not.toHaveBeenCalled();
  });
});
