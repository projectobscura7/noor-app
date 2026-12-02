/**
 * Authenticated account + session API route integration tests (P5).
 *
 * Routes under test:
 *   - src/app/api/auth/user/route.ts          GET / PATCH / DELETE
 *   - src/app/api/auth/sessions/route.ts      GET / DELETE
 *   - src/app/api/auth/sessions/[id]/route.ts DELETE
 *
 * Same pattern as public-routes.test.ts / admin-routes.test.ts: the handlers are
 * imported and executed directly with a mocked `@/lib/db` and a mocked
 * `getServerSession`, so validation → handler logic → status + body runs for
 * real without a database or network. The rate limiter is intentionally NOT
 * mocked: the Vitest env blanks the Upstash vars, so `checkRateLimit` uses the
 * in-process sliding window and the thresholds are exercised for real.
 *
 * There is one known schema defect pinned below: in zod 4 the optional
 * `preferences` refinement runs for `undefined` too, so a PATCH body without
 * `preferences` throws inside `safeParse` and the route answers 500. The test
 * documents the current behavior (never silently pass); when the route schema
 * is fixed, that expectation flips to 400 "No valid fields to update".
 */
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/auth', () => ({
  authOptions: {},
  getSessionUserId: vi.fn(async () => null),
}));

vi.mock('next-auth', () => ({
  getServerSession: vi.fn(),
}));

vi.mock('@/lib/password', () => ({
  hashPassword: vi.fn(),
  verifyPassword: vi.fn(),
  getDummyPasswordHash: vi.fn(async () => 'scrypt$dummy$hash'),
}));

import { db, getDb } from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password';
import { GET as userGet, PATCH as userPatch, DELETE as userDelete } from '@/app/api/auth/user/route';
import { GET as sessionsGet, DELETE as sessionsDelete } from '@/app/api/auth/sessions/route';
import { DELETE as sessionDelete } from '@/app/api/auth/sessions/[id]/route';

type ModelMock = Record<'findMany' | 'findUnique' | 'update' | 'updateMany' | 'delete', Mock>;

const dbMock = db as unknown as { user: ModelMock; userSession: ModelMock };

type ServerSession = Awaited<ReturnType<typeof getServerSession>>;

function sessionFor(id = 'user-1', currentSessionId: string | null = 'sess-1'): ServerSession {
  return {
    user: { id, currentSessionId, email: 'user@example.com', name: 'Test User' },
    expires: '2099-01-01T00:00:00.000Z',
  } as unknown as ServerSession;
}

/** Minimal request builder (absolute URL is required by the handlers). */
type NextInit = ConstructorParameters<typeof NextRequest>[1];

let ipSequence = 0;

/**
 * A fresh client IP per request keeps unrelated rate-limit buckets isolated.
 * Tests that assert throttling pass one explicit shared IP instead.
 */
function nextIp(): string {
  ipSequence += 1;
  return `198.51.100.${(ipSequence % 250) + 1}`;
}

function req(path: string, init: NextInit = {}, ip?: string): NextRequest {
  const headers = new Headers(init?.headers);
  headers.set('x-forwarded-for', ip ?? nextIp());
  return new NextRequest(`http://localhost:3000${path}`, { ...init, headers });
}

function jsonReq(path: string, method: 'PATCH' | 'DELETE', body: unknown, ip?: string): NextRequest {
  return req(path, { method, body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, ip);
}

function routeParams(id: string) {
  return { params: Promise.resolve({ id }) };
}

beforeEach(() => {
  vi.restoreAllMocks();

  vi.mocked(getServerSession).mockReset();
  vi.mocked(getServerSession).mockResolvedValue(null);

  vi.mocked(verifyPassword).mockReset();
  vi.mocked(verifyPassword).mockResolvedValue(true);

  vi.mocked(hashPassword).mockReset();
  vi.mocked(hashPassword).mockResolvedValue('scrypt$mock$new-hash');

  // The shared fake starts "empty but healthy" for every test.
  vi.mocked(getDb).mockReturnValue(db);
  dbMock.user.findUnique.mockReset().mockResolvedValue(null);
  dbMock.user.update.mockReset().mockResolvedValue({ id: 'user-1' });
  dbMock.user.delete.mockReset().mockResolvedValue({ id: 'user-1' });

  dbMock.userSession.findMany.mockReset().mockResolvedValue([]);
  dbMock.userSession.findUnique.mockReset().mockResolvedValue(null);
  dbMock.userSession.update.mockReset().mockResolvedValue({ id: 'sess-1' });
  dbMock.userSession.updateMany.mockReset().mockResolvedValue({ count: 0 });
});

describe('GET /api/auth/user', () => {
  it('returns 401 without a session', async () => {
    const res = await userGet(req('/api/auth/user'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 404 when the session points at a user that no longer exists', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await userGet(req('/api/auth/user'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
    expect(dbMock.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'user-1' } }));
  });

  it('returns the selected profile fields with Cache-Control: no-store', async () => {
    const profile = {
      id: 'user-1',
      email: 'user@example.com',
      name: 'Test User',
      image: null,
      emailVerified: new Date('2026-01-02T03:04:05.000Z'),
      provider: 'credentials',
      providerAccountId: null,
      preferences: { theme: 'dark' },
      rememberMe: false,
      createdAt: new Date('2025-12-01T00:00:00.000Z'),
      lastLoginAt: null,
    };
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue(profile);

    const res = await userGet(req('/api/auth/user'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(JSON.parse(JSON.stringify({ user: profile })));

    const args = dbMock.user.findUnique.mock.calls[0][0];
    expect(args.where).toEqual({ id: 'user-1' });
    expect(args.select).toMatchObject({
      id: true,
      email: true,
      name: true,
      image: true,
      emailVerified: true,
      provider: true,
      providerAccountId: true,
      preferences: true,
      rememberMe: true,
      createdAt: true,
      lastLoginAt: true,
    });
    // Password material must never be selected into the profile response.
    expect(args.select.passwordHash).toBeUndefined();
  });

  it('returns 500 instead of a silent 200 when the lookup rejects', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockRejectedValue(new Error('database down'));

    const res = await userGet(req('/api/auth/user'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to fetch profile' });
  });
});

describe('PATCH /api/auth/user', () => {
  it('returns 401 without a session', async () => {
    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', { preferences: {} }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 429 once the 20/min update limit is exhausted', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: {} });
    const ip = '203.0.113.10';

    for (let i = 0; i < 20; i += 1) {
      const allowed = await userPatch(jsonReq('/api/auth/user', 'PATCH', { preferences: { theme: 'dark' } }, ip));
      expect(allowed.status).toBe(200);
    }

    const denied = await userPatch(jsonReq('/api/auth/user', 'PATCH', { preferences: { theme: 'dark' } }, ip));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toEqual({ error: 'Too many requests' });
  });

  const invalidPatches: Array<[string, Record<string, unknown>]> = [
    // `preferences: {}` is included so the request reaches the field rules
    // instead of tripping the optional-preferences schema defect documented
    // in the empty-body test below.
    ['currentPassword without newPassword', { preferences: {}, currentPassword: 'old-password' }],
    ['newPassword shorter than 8 characters', { preferences: {}, newPassword: 'short' }],
    ['an invalid image URL', { preferences: {}, image: 'not-a-url' }],
    ['preferences larger than 32 KB', { preferences: { blob: 'x'.repeat(33_000) } }],
  ];

  it.each(invalidPatches)('returns 400 for %s', async (_label, patch) => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', patch));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Invalid request');
  });

  it('returns 404 when the authenticated user no longer exists', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', { preferences: { theme: 'dark' } }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
  });

  it('refuses password changes for social-login accounts', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: {}, passwordHash: null });

    const res = await userPatch(
      jsonReq('/api/auth/user', 'PATCH', { preferences: {}, currentPassword: 'old-password', newPassword: 'new-password-123' })
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Cannot change password for social login accounts' });
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it('rejects an incorrect current password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: {}, passwordHash: 'scrypt$old$hash' });
    vi.mocked(verifyPassword).mockResolvedValue(false);

    const res = await userPatch(
      jsonReq('/api/auth/user', 'PATCH', { preferences: {}, currentPassword: 'wrong-password', newPassword: 'new-password-123' })
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Current password is incorrect' });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it('rejects an empty body with the "No valid fields" 400 instead of crashing', async () => {
    // Regression: in zod 4 `.optional().refine(...)` also ran for `undefined`,
    // so `safeParse({})` threw and the route answered 500. The refine now
    // guards undefined, so the intended 400 is reachable.
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: null });

    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', {}));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'No valid fields to update' });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it('updates a name without requiring preferences (profile form)', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: null });
    dbMock.user.update.mockResolvedValue({ id: 'user-1', name: 'E2E User Updated' });

    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', { name: 'E2E User Updated' }));

    expect(res.status).toBe(200);
    expect((await res.json()).user).toEqual({ id: 'user-1', name: 'E2E User Updated' });
    expect(dbMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { name: 'E2E User Updated' },
      })
    );
  });

  it('updates name/image and merges preferences into the stored object', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: { theme: 'dark', language: 'en' } });
    dbMock.user.update.mockResolvedValue({ id: 'user-1', name: 'New Name' });

    const res = await userPatch(
      jsonReq('/api/auth/user', 'PATCH', {
        name: 'New Name',
        image: 'https://example.com/avatar.png',
        preferences: { theme: 'light' },
      })
    );
    expect(res.status).toBe(200);
    expect((await res.json()).user).toEqual({ id: 'user-1', name: 'New Name' });

    expect(dbMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          name: 'New Name',
          image: 'https://example.com/avatar.png',
          preferences: { theme: 'light', language: 'en' },
        },
      })
    );
  });

  it('hashes a new password and revokes every other session', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor('user-1', 'sess-1'));
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: {}, passwordHash: 'scrypt$old$hash' });
    vi.mocked(verifyPassword).mockResolvedValue(true);
    vi.mocked(hashPassword).mockResolvedValue('scrypt$mock$new-hash');

    const res = await userPatch(
      jsonReq('/api/auth/user', 'PATCH', { preferences: {}, currentPassword: 'old-password', newPassword: 'new-password-123' })
    );
    expect(res.status).toBe(200);
    expect(verifyPassword).toHaveBeenCalledWith('old-password', 'scrypt$old$hash');
    expect(hashPassword).toHaveBeenCalledWith('new-password-123');

    expect(dbMock.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ passwordHash: 'scrypt$mock$new-hash' }) })
    );
    // F040: every other active session is revoked, the current one survives.
    expect(dbMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null, id: { not: 'sess-1' } },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 500 when the update rejects', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', preferences: {} });
    dbMock.user.update.mockRejectedValue(new Error('write failed'));

    const res = await userPatch(jsonReq('/api/auth/user', 'PATCH', { preferences: { theme: 'dark' } }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to update profile' });
  });
});

describe('DELETE /api/auth/user', () => {
  it('returns 401 without a session', async () => {
    const res = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 429 on the third request from the same IP (2/hour)', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    const ip = '203.0.113.20';

    for (let i = 0; i < 2; i += 1) {
      const allowed = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: false }, ip));
      expect(allowed.status).toBe(400); // Please confirm account deletion
    }

    const denied = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }, ip));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toEqual({ error: 'Too many requests' });
    expect(dbMock.user.delete).not.toHaveBeenCalled();
  });

  it('requires explicit confirmation', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    // Missing `confirm` fails the zod schema ("Invalid request"); only an
    // explicit `false` reaches the human-readable confirmation error.
    const missing = await userDelete(jsonReq('/api/auth/user', 'DELETE', {}));
    expect(missing.status).toBe(400);
    expect((await missing.json()).error).toBe('Invalid request');

    const declined = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: false }));
    expect(declined.status).toBe(400);
    expect(await declined.json()).toEqual({ error: 'Please confirm account deletion' });

    expect(dbMock.user.delete).not.toHaveBeenCalled();
  });

  it('requires the correct password for password accounts', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', passwordHash: 'scrypt$old$hash' });

    const missing = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'Password required for deletion' });

    vi.mocked(verifyPassword).mockResolvedValue(false);
    const wrong = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true, password: 'wrong-password' }));
    expect(wrong.status).toBe(400);
    expect(await wrong.json()).toEqual({ error: 'Incorrect password' });

    expect(dbMock.user.delete).not.toHaveBeenCalled();
  });

  it('returns 404 when the user is already gone', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'User not found' });
    expect(dbMock.user.delete).not.toHaveBeenCalled();
  });

  it('deletes a social-login account (no passwordHash) without asking for a password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', passwordHash: null });

    const res = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Account deleted' });
    expect(verifyPassword).not.toHaveBeenCalled();
    expect(dbMock.user.delete).toHaveBeenCalledWith({ where: { id: 'user-1' } });
  });

  it('deletes a password account after verifying the password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', passwordHash: 'scrypt$old$hash' });
    vi.mocked(verifyPassword).mockResolvedValue(true);

    const res = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true, password: 'correct-password' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Account deleted' });
    expect(verifyPassword).toHaveBeenCalledWith('correct-password', 'scrypt$old$hash');
    expect(dbMock.user.delete).toHaveBeenCalledWith({ where: { id: 'user-1' } });
  });

  it('returns 500 when the delete rejects', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.user.findUnique.mockResolvedValue({ id: 'user-1', passwordHash: null });
    dbMock.user.delete.mockRejectedValue(new Error('foreign key constraint'));

    const res = await userDelete(jsonReq('/api/auth/user', 'DELETE', { confirm: true }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to delete account' });
  });
});

describe('GET /api/auth/sessions', () => {
  it('returns 401 without a session', async () => {
    const res = await sessionsGet(req('/api/auth/sessions'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 429 after 30 requests from the same IP within a minute', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    const ip = '203.0.113.30';

    for (let i = 0; i < 30; i += 1) {
      const allowed = await sessionsGet(req('/api/auth/sessions', {}, ip));
      expect(allowed.status).toBe(200);
    }

    const denied = await sessionsGet(req('/api/auth/sessions', {}, ip));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toEqual({ error: 'Too many requests' });
  });

  it('lists the sessions for the current user with the current session id and no-store', async () => {
    const rows = [
      {
        id: 'sess-1',
        ip: '1.2.3.4',
        userAgent: 'test-agent',
        deviceInfo: null,
        location: null,
        lastActive: new Date('2026-01-01T00:00:00.000Z'),
        expiresAt: new Date('2026-02-01T00:00:00.000Z'),
        createdAt: new Date('2025-12-01T00:00:00.000Z'),
        revokedAt: null,
      },
    ];
    vi.mocked(getServerSession).mockResolvedValue(sessionFor('user-1', 'sess-1'));
    dbMock.userSession.findMany.mockResolvedValue(rows);

    const res = await sessionsGet(req('/api/auth/sessions'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual(JSON.parse(JSON.stringify({ sessions: rows, currentSessionId: 'sess-1' })));
    expect(dbMock.userSession.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1' }, orderBy: { lastActive: 'desc' } })
    );
  });

  it('returns 500 when the session query rejects', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findMany.mockRejectedValue(new Error('database down'));

    const res = await sessionsGet(req('/api/auth/sessions'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to fetch sessions' });
  });
});

describe('DELETE /api/auth/sessions', () => {
  it('returns 401 without a session', async () => {
    const res = await sessionsDelete(req('/api/auth/sessions', { method: 'DELETE' }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('returns 429 after 5 revoke-all requests per hour from the same IP', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.updateMany.mockResolvedValue({ count: 2 });
    const ip = '203.0.113.40';

    for (let i = 0; i < 5; i += 1) {
      const allowed = await sessionsDelete(req('/api/auth/sessions', { method: 'DELETE' }, ip));
      expect(allowed.status).toBe(200);
    }

    const denied = await sessionsDelete(req('/api/auth/sessions', { method: 'DELETE' }, ip));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toEqual({ error: 'Too many requests' });
  });

  it('revokes every other active session and reports the count', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor('user-1', 'sess-1'));
    dbMock.userSession.updateMany.mockResolvedValue({ count: 3 });

    const res = await sessionsDelete(req('/api/auth/sessions', { method: 'DELETE' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'All other sessions revoked', count: 3 });
    expect(dbMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', id: { not: 'sess-1' }, revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 500 when the revocation fails', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.updateMany.mockRejectedValue(new Error('database down'));

    const res = await sessionsDelete(req('/api/auth/sessions', { method: 'DELETE' }));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to revoke sessions' });
    expect(dbMock.userSession.updateMany).toHaveBeenCalled();
  });
});

describe('DELETE /api/auth/sessions/[id]', () => {
  it('returns 401 without a session', async () => {
    const res = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }), routeParams('sess-1'));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
  });

  it('rejects session ids longer than 64 characters', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await sessionDelete(req('/api/auth/sessions/long', { method: 'DELETE' }), routeParams('x'.repeat(65)));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid session id' });
    expect(dbMock.userSession.findUnique).not.toHaveBeenCalled();
  });

  it('returns 429 after 20 revoke requests per minute from the same IP', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findUnique.mockResolvedValue({ id: 'sess-1', userId: 'user-1', revokedAt: null });
    const ip = '203.0.113.50';

    for (let i = 0; i < 20; i += 1) {
      const allowed = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }, ip), routeParams('sess-1'));
      expect(allowed.status).toBe(200);
    }

    const denied = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }, ip), routeParams('sess-1'));
    expect(denied.status).toBe(429);
    expect(await denied.json()).toEqual({ error: 'Too many requests' });
  });

  it('returns 404 for an unknown session id', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());

    const res = await sessionDelete(req('/api/auth/sessions/nope', { method: 'DELETE' }), routeParams('nope'));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'Session not found' });
    expect(dbMock.userSession.update).not.toHaveBeenCalled();
  });

  it("refuses to revoke another user's session", async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findUnique.mockResolvedValue({ id: 'sess-x', userId: 'someone-else', revokedAt: null });

    const res = await sessionDelete(req('/api/auth/sessions/sess-x', { method: 'DELETE' }), routeParams('sess-x'));
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'Unauthorized' });
    expect(dbMock.userSession.update).not.toHaveBeenCalled();
  });

  it('returns 400 for a session that is already revoked', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findUnique.mockResolvedValue({ id: 'sess-1', userId: 'user-1', revokedAt: new Date() });

    const res = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }), routeParams('sess-1'));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Session already revoked' });
    expect(dbMock.userSession.update).not.toHaveBeenCalled();
  });

  it('revokes an owned session and records a revocation timestamp', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findUnique.mockResolvedValue({ id: 'sess-1', userId: 'user-1', revokedAt: null });

    const res = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }), routeParams('sess-1'));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Session revoked' });
    expect(dbMock.userSession.update).toHaveBeenCalledWith({
      where: { id: 'sess-1' },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 500 when the revocation update rejects', async () => {
    vi.mocked(getServerSession).mockResolvedValue(sessionFor());
    dbMock.userSession.findUnique.mockResolvedValue({ id: 'sess-1', userId: 'user-1', revokedAt: null });
    dbMock.userSession.update.mockRejectedValue(new Error('database down'));

    const res = await sessionDelete(req('/api/auth/sessions/sess-1', { method: 'DELETE' }), routeParams('sess-1'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to revoke session' });
  });
});
