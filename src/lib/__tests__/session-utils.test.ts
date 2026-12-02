/**
 * Session utilities: device parsing, token generation, session lifecycle.
 *
 * `@/lib/db` is mocked with a single `userSession` model; all functions read it
 * through `getDb()`, so no database or Next.js server context is needed.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const userSession = {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  };
  return { userSession };
});

vi.mock('@/lib/db', () => ({
  getDb: () => ({ userSession: mocks.userSession }),
}));

import {
  cleanupExpiredSessions,
  createUserSession,
  generateSessionToken,
  getClientInfo,
  revokeAllUserSessions,
  revokeUserSession,
  validateSessionToken,
} from '@/lib/session-utils';

const DAY_MS = 24 * 60 * 60 * 1000;

function webRequest(userAgent: string, forwardedFor = '203.0.113.9'): Request {
  return new Request('http://localhost/api/test', {
    headers: { 'user-agent': userAgent, 'x-forwarded-for': forwardedFor },
  });
}

beforeEach(() => {
  mocks.userSession.findUnique.mockReset().mockResolvedValue(null);
  mocks.userSession.create.mockReset().mockResolvedValue({ id: 'sess-1' });
  mocks.userSession.update.mockReset().mockResolvedValue({});
  mocks.userSession.updateMany.mockReset().mockResolvedValue({ count: 0 });
  mocks.userSession.deleteMany.mockReset().mockResolvedValue({ count: 0 });
});

describe('getClientInfo', () => {
  it('extracts the client IP and parses desktop browsers and OSes', () => {
    const chrome = getClientInfo(
      webRequest(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      )
    );
    expect(chrome.ip).toBe('203.0.113.9');
    expect(chrome.deviceInfo).toBe('Chrome on Windows 10/11 (Desktop)');
    expect(chrome.userAgent).toContain('Chrome/120');
    expect(chrome.location).toBeUndefined();

    const edge = getClientInfo(
      webRequest('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/120 Safari/537.36 Edg/120.0')
    );
    expect(edge.deviceInfo).toBe('Edge on Windows 10/11 (Desktop)');

    const firefox = getClientInfo(webRequest('Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0'));
    expect(firefox.deviceInfo).toBe('Firefox on Linux (Desktop)');

    const safari = getClientInfo(
      webRequest('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15')
    );
    expect(safari.deviceInfo).toBe('Safari on macOS (Desktop)');

    const opera = getClientInfo(webRequest('Opera/9.80 (Windows NT 6.1) Presto/2.12 Version/12.18'));
    expect(opera.deviceInfo).toBe('Opera on Windows 7 (Desktop)');

    const android = getClientInfo(
      webRequest('Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36')
    );
    expect(android.deviceInfo).toBe('Chrome on Android (Mobile)');

    const iosTablet = getClientInfo(
      webRequest('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Safari/604.1')
    );
    // The macOS check intentionally wins for Apple UAs (historic behaviour).
    expect(iosTablet.deviceInfo).toBe('Safari on macOS (Tablet)');

    expect(getClientInfo(webRequest('curl/8.0')).deviceInfo).toBe('Unknown on Unknown (Desktop)');
  });

  it('handles Node-style headers including array values', () => {
    const info = getClientInfo({
      headers: {
        'user-agent': ['Mozilla/5.0 (Windows NT 6.3) Firefox/120.0'],
        'x-forwarded-for': '198.51.100.7',
      },
    });
    expect(info.ip).toBe('198.51.100.7');
    expect(info.deviceInfo).toBe('Firefox on Windows 8.1 (Desktop)');
  });

  it('degrades to unknown when headers are absent', () => {
    expect(getClientInfo({ headers: {} })).toEqual({
      ip: 'unknown',
      userAgent: 'unknown',
      deviceInfo: 'Unknown on Unknown (Desktop)',
      location: undefined,
    });
  });
});

describe('generateSessionToken', () => {
  it('returns a 64-hex-character random token', () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(b).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(b);
  });
});

describe('createUserSession', () => {
  const info = { ip: '203.0.113.9', userAgent: 'UA', deviceInfo: 'Chrome on Windows 10/11 (Desktop)' };

  it('stores the device info and a 30-day expiry for rememberMe', async () => {
    const before = Date.now();
    const id = await createUserSession('user-1', info, true);
    expect(id).toBe('sess-1');

    const data = mocks.userSession.create.mock.calls[0][0].data;
    expect(data.userId).toBe('user-1');
    expect(data.token).toMatch(/^[0-9a-f]{64}$/);
    expect(data.ip).toBe('203.0.113.9');
    expect(data.userAgent).toBe('UA');
    expect(data.deviceInfo).toContain('Chrome');
    expect(data.expiresAt.getTime()).toBeGreaterThanOrEqual(before + 30 * DAY_MS - 5_000);
    expect(data.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 30 * DAY_MS + 5_000);
  });

  it('uses a 7-day expiry without rememberMe', async () => {
    await createUserSession('user-1', info, false);
    const data = mocks.userSession.create.mock.calls[0][0].data;
    expect(data.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 7 * DAY_MS + 5_000);
    expect(data.expiresAt.getTime()).toBeGreaterThanOrEqual(Date.now() + 7 * DAY_MS - 5_000);
  });
});

describe('revokeUserSession', () => {
  it('returns false for an unknown session', async () => {
    mocks.userSession.findUnique.mockResolvedValueOnce(null);
    expect(await revokeUserSession('sess-1', 'user-1')).toBe(false);
    expect(mocks.userSession.update).not.toHaveBeenCalled();
  });

  it('returns false when the session belongs to another user', async () => {
    mocks.userSession.findUnique.mockResolvedValueOnce({ id: 'sess-1', userId: 'other' });
    expect(await revokeUserSession('sess-1', 'user-1')).toBe(false);
    expect(mocks.userSession.update).not.toHaveBeenCalled();
  });

  it('stamps revokedAt for the owner', async () => {
    mocks.userSession.findUnique.mockResolvedValueOnce({ id: 'sess-1', userId: 'user-1' });
    expect(await revokeUserSession('sess-1', 'user-1')).toBe(true);
    expect(mocks.userSession.update).toHaveBeenCalledWith({
      where: { id: 'sess-1' },
      data: { revokedAt: expect.any(Date) },
    });
  });
});

describe('revokeAllUserSessions', () => {
  it('revokes every active session and returns the count', async () => {
    mocks.userSession.updateMany.mockResolvedValueOnce({ count: 3 });
    expect(await revokeAllUserSessions('user-1')).toBe(3);
    expect(mocks.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null, id: undefined },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('can keep the current session alive', async () => {
    mocks.userSession.updateMany.mockResolvedValueOnce({ count: 2 });
    await revokeAllUserSessions('user-1', 'keep-me');
    expect(mocks.userSession.updateMany.mock.calls[0][0].where).toEqual({
      userId: 'user-1',
      revokedAt: null,
      id: { not: 'keep-me' },
    });
  });
});

describe('validateSessionToken', () => {
  it('rejects unknown, revoked and expired sessions', async () => {
    mocks.userSession.findUnique.mockResolvedValueOnce(null);
    expect(await validateSessionToken('tok')).toBeNull();

    mocks.userSession.findUnique.mockResolvedValueOnce({
      id: 's',
      userId: 'u',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + DAY_MS),
    });
    expect(await validateSessionToken('tok')).toBeNull();

    mocks.userSession.findUnique.mockResolvedValueOnce({
      id: 's',
      userId: 'u',
      revokedAt: null,
      expiresAt: new Date(Date.now() - 1_000),
    });
    expect(await validateSessionToken('tok')).toBeNull();

    expect(mocks.userSession.update).not.toHaveBeenCalled();
  });

  it('returns the owner and refreshes lastActive for a valid session', async () => {
    mocks.userSession.findUnique.mockResolvedValueOnce({
      id: 'sess-9',
      userId: 'user-9',
      revokedAt: null,
      expiresAt: new Date(Date.now() + DAY_MS),
    });

    expect(await validateSessionToken('tok-9')).toEqual({ userId: 'user-9', sessionId: 'sess-9' });
    expect(mocks.userSession.findUnique).toHaveBeenCalledWith({
      where: { token: 'tok-9' },
      select: { id: true, userId: true, expiresAt: true, revokedAt: true },
    });
    expect(mocks.userSession.update).toHaveBeenCalledWith({
      where: { id: 'sess-9' },
      data: { lastActive: expect.any(Date) },
    });
  });
});

describe('cleanupExpiredSessions', () => {
  it('deletes sessions whose expiry passed and returns the count', async () => {
    mocks.userSession.deleteMany.mockResolvedValueOnce({ count: 7 });
    expect(await cleanupExpiredSessions()).toBe(7);
    expect(mocks.userSession.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lt: expect.any(Date) } },
    });
  });
});
