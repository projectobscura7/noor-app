import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => {
  process.env.PUSH_DISPATCH_SECRET = 'test-dispatch-secret';
  return {
    pushConfigured: vi.fn(() => true),
    dispatch: vi.fn(async () => ({
      configured: true,
      scanned: 2,
      sent: 1,
      skipped: 0,
      failed: 0,
      removed: 0,
    })),
  };
});

vi.mock('@/lib/push-config', () => ({
  pushConfigured: mocks.pushConfigured,
}));

vi.mock('@/lib/push-dispatch', () => ({
  dispatchDuePushReminders: mocks.dispatch,
}));

import { GET, POST } from '@/app/api/push/dispatch/route';

function req(method: 'GET' | 'POST', secret?: string): NextRequest {
  return new NextRequest('http://localhost:3000/api/push/dispatch', {
    method,
    headers: secret ? { 'x-push-dispatch-secret': secret } : undefined,
  });
}

beforeEach(() => {
  mocks.pushConfigured.mockReturnValue(true);
  mocks.dispatch.mockClear();
});

describe('/api/push/dispatch', () => {
  it('rejects a request without the dispatch secret', async () => {
    const res = await POST(req('POST'));
    expect(res.status).toBe(401);
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('rejects a wrong secret', async () => {
    const res = await POST(req('POST', 'wrong-secret'));
    expect(res.status).toBe(401);
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('returns 503 when push is not configured', async () => {
    mocks.pushConfigured.mockReturnValue(false);
    const res = await POST(req('POST', 'test-dispatch-secret'));
    expect(res.status).toBe(503);
    expect(mocks.dispatch).not.toHaveBeenCalled();
  });

  it('runs a dispatch pass for POST and returns the counters', async () => {
    const res = await POST(req('POST', 'test-dispatch-secret'));

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ scanned: 2, sent: 1 });
    expect(mocks.dispatch).toHaveBeenCalledTimes(1);
  });

  it('supports GET for Vercel-style cron', async () => {
    const res = await GET(req('GET', 'test-dispatch-secret'));
    expect(res.status).toBe(200);
    expect(mocks.dispatch).toHaveBeenCalledTimes(1);
  });
});
