import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';

vi.hoisted(() => {
  process.env.VAPID_PUBLIC_KEY = 'test-public-key';
  process.env.VAPID_PRIVATE_KEY = 'test-private-key';
  process.env.VAPID_SUBJECT = 'mailto:test@example.com';
});

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

vi.mock('@/lib/anon-id', () => ({
  resolveDataOwner: vi.fn(async () => ({ userId: null, anonymousId: 'anon-1' })),
}));

const featureEnabled = vi.hoisted(() => ({ value: true }));
vi.mock('@/lib/feature-flags-server', () => ({
  isFeatureEnabled: vi.fn(async () => featureEnabled.value),
}));

import { GET, POST, DELETE } from '@/app/api/push/subscribe/route';
import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';

const mockedDb = db as unknown as {
  pushSubscription: { findUnique: Mock; upsert: Mock; deleteMany: Mock };
};
const mockedUserId = vi.mocked(getSessionUserId);
const mockedOwner = vi.mocked(resolveDataOwner);
const mockedIsDbAvailable = vi.mocked(isDbAvailable);

const BODY = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
  preferences: {
    timezone: 'Asia/Dubai',
    latitude: 25.2,
    longitude: 55.3,
    methodId: 'mwl',
    asrMethod: "Shafi'i",
    quietStart: 22,
    quietEnd: 6,
    reminders: ['fajr', 'isha'],
    locale: 'en',
  },
};

function request(body: unknown, method = 'POST'): NextRequest {
  return new NextRequest('http://localhost:3000/api/push/subscribe', {
    method,
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

beforeEach(() => {
  mockedIsDbAvailable.mockResolvedValue(true);
  mockedUserId.mockResolvedValue(null);
  mockedOwner.mockResolvedValue({ userId: null, anonymousId: 'anon-1' });
  featureEnabled.value = true;
  mockedDb.pushSubscription.findUnique.mockResolvedValue(null);
  mockedDb.pushSubscription.upsert.mockClear();
  mockedDb.pushSubscription.deleteMany.mockResolvedValue({ count: 1 });
});

describe('GET /api/push/subscribe', () => {
  it('exposes the VAPID public key and configuration state', async () => {
    const res = await GET(
      new NextRequest('http://localhost:3000/api/push/subscribe')
    );

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({
      configured: true,
      publicKey: 'test-public-key',
    });
  });

  it('reports unconfigured when the push_reminders feature flag is off', async () => {
    featureEnabled.value = false;

    const res = await GET(
      new NextRequest('http://localhost:3000/api/push/subscribe')
    );

    expect(await res.json()).toEqual({ configured: false, publicKey: null });
  });
});

describe('POST /api/push/subscribe', () => {
  it('stores an anonymous subscription with its reminder preferences', async () => {
    const res = await POST(request(BODY));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(mockedDb.pushSubscription.upsert).toHaveBeenCalledWith({
      where: { endpoint: BODY.endpoint },
      create: {
        endpoint: BODY.endpoint,
        userId: null,
        anonymousId: 'anon-1',
        p256dh: 'p256dh-key',
        auth: 'auth-key',
        timezone: 'Asia/Dubai',
        latitude: 25.2,
        longitude: 55.3,
        methodId: 'mwl',
        asrMethod: "Shafi'i",
        quietStart: 22,
        quietEnd: 6,
        reminders: ['fajr', 'isha'],
        locale: 'en',
        planReminderEnabled: false,
        planReminderHour: 20,
      },
      update: expect.objectContaining({ userId: null, anonymousId: 'anon-1' }),
    });
  });

  it('stores the reading-plan reminder preferences', async () => {
    const res = await POST(
      request({
        ...BODY,
        preferences: {
          ...BODY.preferences,
          planReminderEnabled: true,
          planReminderHour: 6,
        },
      })
    );

    expect(res.status).toBe(200);
    expect(mockedDb.pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          planReminderEnabled: true,
          planReminderHour: 6,
        }),
      })
    );
  });

  it('lets a signed-in visitor claim the browser anonymous subscription', async () => {
    mockedUserId.mockResolvedValue('user-1');
    mockedOwner.mockResolvedValue({ userId: 'user-1', anonymousId: null });
    mockedDb.pushSubscription.findUnique.mockResolvedValue({
      endpoint: BODY.endpoint,
      userId: null,
      anonymousId: 'anon-1',
    });

    const res = await POST(request(BODY));

    expect(res.status).toBe(200);
    expect(mockedDb.pushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({ userId: 'user-1', anonymousId: null }),
      })
    );
  });

  it('refuses to reassign another account subscription', async () => {
    mockedUserId.mockResolvedValue('user-1');
    mockedOwner.mockResolvedValue({ userId: 'user-1', anonymousId: null });
    mockedDb.pushSubscription.findUnique.mockResolvedValue({
      endpoint: BODY.endpoint,
      userId: 'someone-else',
      anonymousId: null,
    });

    const res = await POST(request(BODY));

    expect(res.status).toBe(403);
    expect(mockedDb.pushSubscription.upsert).not.toHaveBeenCalled();
  });

  it('rejects an invalid timezone', async () => {
    const res = await POST(
      request({ ...BODY, preferences: { ...BODY.preferences, timezone: 'Not/AZone' } })
    );

    expect(res.status).toBe(400);
    expect(mockedDb.pushSubscription.upsert).not.toHaveBeenCalled();
  });

  it('rejects unknown prayer keys', async () => {
    const res = await POST(
      request({ ...BODY, preferences: { ...BODY.preferences, reminders: ['tahajjud'] } })
    );
    expect(res.status).toBe(400);
  });

  it('rejects endpoints outside the push-service allowlist', async () => {
    for (const endpoint of [
      'https://evil.example/push',
      'http://fcm.googleapis.com/fcm/send/x',
      'https://fcm.googleapis.com:8443/fcm/send/x',
      'https://127.0.0.1/push',
    ]) {
      const res = await POST(request({ ...BODY, endpoint }));
      expect(res.status).toBe(400);
    }
    expect(mockedDb.pushSubscription.upsert).not.toHaveBeenCalled();
  });

  it('rejects a malformed body', async () => {
    const res = await POST(
      new NextRequest('http://localhost:3000/api/push/subscribe', {
        method: 'POST',
        body: '{bad json',
        headers: { 'content-type': 'application/json' },
      })
    );
    expect(res.status).toBe(400);
  });

  it('returns 503 when the database is unavailable', async () => {
    mockedIsDbAvailable.mockResolvedValue(false);
    expect((await POST(request(BODY))).status).toBe(503);
  });

  it('returns 503 when the push_reminders feature flag is off', async () => {
    featureEnabled.value = false;
    expect((await POST(request(BODY))).status).toBe(503);
    expect(mockedDb.pushSubscription.upsert).not.toHaveBeenCalled();
  });
});

describe('DELETE /api/push/subscribe', () => {
  it('removes the subscription owned by the caller', async () => {
    const res = await DELETE(request({ endpoint: BODY.endpoint }, 'DELETE'));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, removed: 1 });
    expect(mockedDb.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: { endpoint: BODY.endpoint, anonymousId: 'anon-1' },
    });
  });

  it('scopes deletion to the signed-in account', async () => {
    mockedUserId.mockResolvedValue('user-1');
    mockedOwner.mockResolvedValue({ userId: 'user-1', anonymousId: null });

    await DELETE(request({ endpoint: BODY.endpoint }, 'DELETE'));

    expect(mockedDb.pushSubscription.deleteMany).toHaveBeenCalledWith({
      where: { endpoint: BODY.endpoint, userId: 'user-1' },
    });
  });
});
