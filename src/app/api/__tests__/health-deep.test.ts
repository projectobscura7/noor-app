/**
 * Deep health mode: GET /api/health?deep=1 adds cached upstream probes and a
 * `ready` flag while the default probe stays local-only and fast.
 */
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

const h = vi.hoisted(() => ({
  kvHealth: vi.fn(async () => ({ enabled: false, ok: false, latencyMs: null as number | null })),
  storageInfo: vi.fn(() => ({ driver: 'local', ready: true })),
  rateLimitBackend: vi.fn(() => 'memory'),
  getUpstreamHealth: vi.fn(),
}));

vi.mock('@/lib/kv', () => ({ kvHealth: h.kvHealth }));
vi.mock('@/lib/storage', () => ({ storageInfo: h.storageInfo }));
vi.mock('@/lib/rate-limit', () => ({ rateLimitBackend: h.rateLimitBackend }));
vi.mock('@/lib/health-checks', () => ({ getUpstreamHealth: h.getUpstreamHealth }));

import { GET } from '@/app/api/health/route';
import { db, isDbAvailable } from '@/lib/db';

const mockedDb = db as unknown as { $queryRaw: Mock };
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

const OK_UPSTREAMS = {
  ok: true,
  cached: false,
  checkedAt: '2026-12-14T00:00:00.000Z',
  results: [
    { name: 'quran-api', ok: true, status: 200, latencyMs: 40 },
    { name: 'quran-com', ok: true, status: 200, latencyMs: 50 },
  ],
};

function deepReq(query = 'deep=1'): NextRequest {
  return new NextRequest(`http://localhost:3000/api/health?${query}`);
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedIsDbAvailable.mockResolvedValue(true);
  mockedDb.$queryRaw.mockResolvedValue([{ '1': 1 }]);
  h.getUpstreamHealth.mockResolvedValue(OK_UPSTREAMS);
});

describe('GET /api/health deep mode', () => {
  it('does not probe upstreams by default', async () => {
    const res = await GET(new NextRequest('http://localhost:3000/api/health'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.upstreams).toBeUndefined();
    expect(body.ready).toBeUndefined();
    expect(h.getUpstreamHealth).not.toHaveBeenCalled();
  });

  it('adds upstream results and ready=true when everything is healthy', async () => {
    const res = await GET(deepReq());
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ready).toBe(true);
    expect(body.upstreams).toEqual(OK_UPSTREAMS);
    expect(h.getUpstreamHealth).toHaveBeenCalledTimes(1);
  });

  it('accepts deep=true as an alias', async () => {
    const res = await GET(deepReq('deep=true'));
    expect(res.status).toBe(200);
    expect((await res.json()).upstreams).toEqual(OK_UPSTREAMS);
  });

  it('returns 503 with ready=false when an upstream is down but keeps database ok true', async () => {
    h.getUpstreamHealth.mockResolvedValue({
      ...OK_UPSTREAMS,
      ok: false,
      results: [
        { name: 'quran-api', ok: true, status: 200, latencyMs: 40 },
        { name: 'quran-com', ok: false, status: null, latencyMs: null },
      ],
    });
    const res = await GET(deepReq());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ready).toBe(false);
    expect(body.upstreams.ok).toBe(false);
  });

  it('returns 503 with ready=false when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    const res = await GET(deepReq());
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.ready).toBe(false);
  });
});
