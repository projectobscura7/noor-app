/**
 * TOTP two-factor API route integration tests.
 *
 * Routes under test:
 *   - src/app/api/auth/2fa/route.ts                    GET status
 *   - src/app/api/auth/2fa/setup/route.ts              POST begin enrollment
 *   - src/app/api/auth/2fa/enable/route.ts             POST verify + enable
 *   - src/app/api/auth/2fa/disable/route.ts            POST password + code
 *   - src/app/api/auth/2fa/recovery-codes/route.ts     POST regenerate codes
 *
 * Same pattern as auth-user.test.ts: real handlers run against a mocked
 * `@/lib/db` and `getServerSession`; the schema, crypto envelope and the
 * in-process rate limiter are exercised for real (the Vitest env blanks the
 * Upstash vars and sets NEXTAUTH_SECRET, so the AES-GCM envelope works).
 */
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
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

import { db, getDb, isDbAvailable } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import {
  decryptTwoFactorPayload,
  encryptTwoFactorPayload,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  totpStepAt,
} from '@/lib/two-factor';
import { GET as statusGet } from '@/app/api/auth/2fa/route';
import { POST as setupPost } from '@/app/api/auth/2fa/setup/route';
import { POST as enablePost } from '@/app/api/auth/2fa/enable/route';
import { POST as disablePost } from '@/app/api/auth/2fa/disable/route';
import { POST as recoveryPost } from '@/app/api/auth/2fa/recovery-codes/route';

type ModelMock = Record<'findUnique' | 'update' | 'updateMany', Mock>;
const dbMock = db as unknown as { user: ModelMock; userSession: ModelMock };

type ServerSession = Awaited<ReturnType<typeof getServerSession>>;

function signedIn(id = 'user-1', currentSessionId: string | null = 'sess-current'): ServerSession {
  return {
    user: { id, currentSessionId, email: 'user@example.com', name: 'Test User' },
    expires: '2099-01-01T00:00:00.000Z',
  } as unknown as ServerSession;
}

function req(path: string, method = 'POST', body?: unknown): NextRequest {
  const init: ConstructorParameters<typeof NextRequest>[1] = { method };
  if (body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
    init.headers = { 'content-type': 'application/json' };
  }
  return new NextRequest(`http://localhost:3000${path}`, init);
}

const RECOVERY_CODE_RE = /^[A-Z2-9]{5}-[A-Z2-9]{5}$/;

function enabledUser(secret = generateTotpSecret()) {
  const recoveryCodes = generateRecoveryCodes(4);
  const hashes = recoveryCodes.map(hashRecoveryCode);
  const stored = encryptTwoFactorPayload({ secret, recoveryCodeHashes: hashes });
  return {
    secret,
    recoveryCodes,
    hashes,
    stored,
    user: {
      passwordHash: 'scrypt$stored$hash',
      twoFactorEnabled: true,
      twoFactorSecret: stored,
    },
  };
}

beforeEach(() => {
  vi.mocked(getServerSession).mockReset().mockResolvedValue(null);
  vi.mocked(isDbAvailable).mockReset().mockResolvedValue(true);
  vi.mocked(getDb).mockReturnValue(db);
  vi.mocked(verifyPassword).mockReset().mockResolvedValue(true);

  dbMock.user.findUnique.mockReset().mockResolvedValue(null);
  dbMock.user.update.mockReset().mockResolvedValue({ id: 'user-1' });
  dbMock.user.updateMany.mockReset().mockResolvedValue({ count: 1 });
  dbMock.userSession.updateMany.mockReset().mockResolvedValue({ count: 1 });
});

describe('GET /api/auth/2fa', () => {
  it('returns 401 without a session', async () => {
    const res = await statusGet();
    expect(res.status).toBe(401);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns 404 when the session user no longer exists', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    const res = await statusGet();
    expect(res.status).toBe(404);
  });

  it('maps enabled / pending state without exposing the secret payload', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());

    dbMock.user.findUnique.mockResolvedValueOnce({
      twoFactorEnabled: true,
      twoFactorSecret: 'v1.secret-payload',
    });
    const enabledRes = await statusGet();
    expect(enabledRes.status).toBe(200);
    expect(enabledRes.headers.get('cache-control')).toBe('no-store');
    const enabledBody = await enabledRes.json();
    expect(enabledBody).toEqual({ enabled: true, pending: false });
    expect(JSON.stringify(enabledBody)).not.toContain('secret-payload');

    dbMock.user.findUnique.mockResolvedValueOnce({
      twoFactorEnabled: false,
      twoFactorSecret: 'v1.pending-payload',
    });
    const pendingRes = await statusGet();
    expect(await pendingRes.json()).toEqual({ enabled: false, pending: true });

    dbMock.user.findUnique.mockResolvedValueOnce({
      twoFactorEnabled: false,
      twoFactorSecret: null,
    });
    expect(await (await statusGet()).json()).toEqual({ enabled: false, pending: false });

    // Only safe status columns are selected.
    expect(dbMock.user.findUnique.mock.calls[0][0].select).toEqual({
      twoFactorEnabled: true,
      twoFactorSecret: true,
    });
  });
});

describe('POST /api/auth/2fa/setup', () => {
  const path = '/api/auth/2fa/setup';

  it('returns 401 without a session', async () => {
    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(401);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects malformed and non-object bodies', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    expect((await setupPost(req(path, 'POST', '{bad'))).status).toBe(400);
    expect((await setupPost(req(path, 'POST', { password: 'pw', extra: true }))).status).toBe(400);
    expect((await setupPost(req(path, 'POST', {}))).status).toBe(400);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns 404 when the user is missing', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(404);
  });

  it('refuses to re-enroll an account that already has 2FA enabled', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    dbMock.user.findUnique.mockResolvedValue({
      email: 'user@example.com',
      passwordHash: 'hash',
      twoFactorEnabled: true,
    });
    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'ALREADY_ENABLED' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects social accounts with no password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    dbMock.user.findUnique.mockResolvedValue({
      email: 'user@example.com',
      passwordHash: null,
      twoFactorEnabled: false,
    });
    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'PASSWORD_REQUIRED' });
    expect(verifyPassword).not.toHaveBeenCalled();
  });

  it('requires the correct current password before generating a secret', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    dbMock.user.findUnique.mockResolvedValue({
      email: 'user@example.com',
      passwordHash: 'hash',
      twoFactorEnabled: false,
    });
    vi.mocked(verifyPassword).mockResolvedValue(false);
    const res = await setupPost(req(path, 'POST', { password: 'wrong' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'INCORRECT_PASSWORD' });
    expect(verifyPassword).toHaveBeenCalledWith('wrong', 'hash');
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('stores an encrypted pending secret and returns the setup details once', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn());
    dbMock.user.findUnique.mockResolvedValue({
      email: 'user@example.com',
      passwordHash: 'hash',
      twoFactorEnabled: false,
    });

    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(body.otpauthUri).toContain('otpauth://totp/Noor:user%40example.com');
    expect(body.otpauthUri).toContain(`secret=${body.secret}`);

    expect(dbMock.user.updateMany).toHaveBeenCalledTimes(1);
    const updateArg = dbMock.user.updateMany.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: 'user-1', twoFactorEnabled: false });
    expect(updateArg.data.twoFactorSecret).not.toContain(body.secret);
    const payload = decryptTwoFactorPayload(updateArg.data.twoFactorSecret);
    expect(payload).toEqual({ secret: body.secret, recoveryCodeHashes: [] });
    // Enrollment is not active until /enable verifies a code.
    expect(updateArg.data).not.toHaveProperty('twoFactorEnabled');
  });

  it('returns 409 when a concurrent request changed the enrollment state', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('setup-conflict-user'));
    dbMock.user.findUnique.mockResolvedValue({
      email: 'user@example.com',
      passwordHash: 'hash',
      twoFactorEnabled: false,
    });
    dbMock.user.updateMany.mockResolvedValueOnce({ count: 0 });
    const res = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'ALREADY_ENABLED' });
  });

  it('rate-limits setup attempts per user', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rl-setup-user'));
    dbMock.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) {
      const res = await setupPost(req(path, 'POST', { password: 'pw' }));
      expect(res.status).toBe(404);
    }
    const limited = await setupPost(req(path, 'POST', { password: 'pw' }));
    expect(limited.status).toBe(429);
  });
});

describe('POST /api/auth/2fa/enable', () => {
  const path = '/api/auth/2fa/enable';

  function pendingUser() {
    const secret = generateTotpSecret();
    return {
      secret,
      user: {
        twoFactorEnabled: false,
        twoFactorSecret: encryptTwoFactorPayload({ secret, recoveryCodeHashes: [] }),
      },
    };
  }

  it('returns 401 without a session', async () => {
    const res = await enablePost(req(path, 'POST', { code: '123456' }));
    expect(res.status).toBe(401);
  });

  it('rejects codes that are not six digits', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-val'));
    expect((await enablePost(req(path, 'POST', { code: '12345' }))).status).toBe(400);
    expect((await enablePost(req(path, 'POST', { code: 'abcdef' }))).status).toBe(400);
    expect((await enablePost(req(path, 'POST', { code: '123456', extra: 1 }))).status).toBe(400);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns 404 when the user is missing', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-404'));
    const res = await enablePost(req(path, 'POST', { code: '123456' }));
    expect(res.status).toBe(404);
  });

  it('returns 409 when 2FA is already enabled', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-enabled'));
    dbMock.user.findUnique.mockResolvedValue({ twoFactorEnabled: true, twoFactorSecret: 'stored' });
    const res = await enablePost(req(path, 'POST', { code: '123456' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'ALREADY_ENABLED' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('requires a readable pending setup', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-pending'));
    dbMock.user.findUnique.mockResolvedValue({ twoFactorEnabled: false, twoFactorSecret: null });
    const missing = await enablePost(req(path, 'POST', { code: '123456' }));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toMatchObject({ code: 'NO_PENDING_SETUP' });

    dbMock.user.findUnique.mockResolvedValue({
      twoFactorEnabled: false,
      twoFactorSecret: 'corrupt',
    });
    const corrupt = await enablePost(req(path, 'POST', { code: '123456' }));
    expect(corrupt.status).toBe(400);
    expect(await corrupt.json()).toMatchObject({ code: 'NO_PENDING_SETUP' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an invalid verification code', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-invalid'));
    const pending = pendingUser();
    dbMock.user.findUnique.mockResolvedValue(pending.user);
    const stale = generateTotpCode(pending.secret, totpStepAt() + 100);
    const res = await enablePost(req(path, 'POST', { code: stale }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'INVALID_CODE' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('enables 2FA, returns hashed-at-rest recovery codes once and revokes other sessions', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-success'));
    const pending = pendingUser();
    dbMock.user.findUnique.mockResolvedValue(pending.user);
    const code = generateTotpCode(pending.secret, totpStepAt());

    const res = await enablePost(req(path, 'POST', { code }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.enabled).toBe(true);
    expect(body.recoveryCodes).toHaveLength(8);
    expect(new Set(body.recoveryCodes).size).toBe(8);
    for (const recoveryCode of body.recoveryCodes) {
      expect(recoveryCode).toMatch(RECOVERY_CODE_RE);
    }

    expect(dbMock.user.update).not.toHaveBeenCalled();
    const updateArg = dbMock.user.updateMany.mock.calls[0][0];
    expect(updateArg.where).toEqual({
      id: 'en-success',
      twoFactorEnabled: false,
      twoFactorSecret: pending.user.twoFactorSecret,
    });
    expect(updateArg.data.twoFactorEnabled).toBe(true);
    expect(updateArg.data.twoFactorSecret).not.toContain(pending.secret);
    const stored = decryptTwoFactorPayload(updateArg.data.twoFactorSecret);
    expect(stored?.secret).toBe(pending.secret);
    expect(stored?.recoveryCodeHashes).toEqual(body.recoveryCodes.map(hashRecoveryCode));

    expect(dbMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'en-success', revokedAt: null, id: { not: 'sess-current' } },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 409 without revoking sessions when the pending state changed mid-request', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-conflict'));
    const pending = pendingUser();
    dbMock.user.findUnique.mockResolvedValue(pending.user);
    dbMock.user.updateMany.mockResolvedValueOnce({ count: 0 });
    const code = generateTotpCode(pending.secret, totpStepAt());
    const res = await enablePost(req(path, 'POST', { code }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'CONFLICT' });
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('rate-limits enable attempts per user', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('en-rl'));
    dbMock.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) {
      expect((await enablePost(req(path, 'POST', { code: '123456' }))).status).toBe(404);
    }
    expect((await enablePost(req(path, 'POST', { code: '123456' }))).status).toBe(429);
  });
});

describe('POST /api/auth/2fa/disable', () => {
  const path = '/api/auth/2fa/disable';

  it('returns 401 without a session', async () => {
    const res = await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }));
    expect(res.status).toBe(401);
  });

  it('rejects malformed bodies', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-valid'));
    expect((await disablePost(req(path, 'POST', { password: 'pw' }))).status).toBe(400);
    expect((await disablePost(req(path, 'POST', { code: '123456' }))).status).toBe(400);
    expect(
      (await disablePost(req(path, 'POST', { password: 'pw', code: '123456', extra: 1 }))).status
    ).toBe(400);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns 404 when the user is missing', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-404'));
    const res = await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }));
    expect(res.status).toBe(404);
  });

  it('returns 400 when 2FA is not enabled', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-notenabled'));
    dbMock.user.findUnique.mockResolvedValue({
      passwordHash: 'hash',
      twoFactorEnabled: false,
      twoFactorSecret: null,
    });
    const res = await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'NOT_ENABLED' });
  });

  it('requires a password account and the correct password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-password'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValueOnce({
      passwordHash: null,
      twoFactorEnabled: true,
      twoFactorSecret: account.stored,
    });
    const noPassword = await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }));
    expect(noPassword.status).toBe(400);
    expect(await noPassword.json()).toMatchObject({ code: 'PASSWORD_REQUIRED' });

    dbMock.user.findUnique.mockResolvedValueOnce(account.user);
    vi.mocked(verifyPassword).mockResolvedValueOnce(false);
    const code = generateTotpCode(account.secret, totpStepAt());
    const wrongPassword = await disablePost(req(path, 'POST', { password: 'wrong', code }));
    expect(wrongPassword.status).toBe(400);
    expect(await wrongPassword.json()).toMatchObject({ code: 'INCORRECT_PASSWORD' });

    // Password is checked before the code: a wrong password plus an invalid
    // code must still report INCORRECT_PASSWORD, never INVALID_CODE.
    dbMock.user.findUnique.mockResolvedValueOnce(account.user);
    vi.mocked(verifyPassword).mockResolvedValueOnce(false);
    const stale = generateTotpCode(account.secret, totpStepAt() + 100);
    const wrongPasswordStale = await disablePost(req(path, 'POST', { password: 'wrong', code: stale }));
    expect(wrongPasswordStale.status).toBe(400);
    expect(await wrongPasswordStale.json()).toMatchObject({ code: 'INCORRECT_PASSWORD' });

    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an invalid code even with the correct password', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-invalid'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    const stale = generateTotpCode(account.secret, totpStepAt() + 100);
    const res = await disablePost(req(path, 'POST', { password: 'pw', code: stale }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'INVALID_CODE' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('fails with 500 when the stored payload is unreadable', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-corrupt'));
    dbMock.user.findUnique.mockResolvedValue({
      passwordHash: 'hash',
      twoFactorEnabled: true,
      twoFactorSecret: 'corrupt',
    });
    const res = await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }));
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: 'TWO_FACTOR_UNAVAILABLE' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('disables with a TOTP code, clears the secret and revokes other sessions', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-totp'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    const code = generateTotpCode(account.secret, totpStepAt());

    const res = await disablePost(req(path, 'POST', { password: 'pw', code }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ enabled: false });

    expect(verifyPassword).toHaveBeenCalledWith('pw', 'scrypt$stored$hash');
    expect(dbMock.user.update).not.toHaveBeenCalled();
    expect(dbMock.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'dis-totp', twoFactorEnabled: true, twoFactorSecret: account.stored },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    expect(dbMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'dis-totp', revokedAt: null, id: { not: 'sess-current' } },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 409 without revoking sessions when the state changed mid-request', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-conflict'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    dbMock.user.updateMany.mockResolvedValueOnce({ count: 0 });
    const code = generateTotpCode(account.secret, totpStepAt());
    const res = await disablePost(req(path, 'POST', { password: 'pw', code }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'CONFLICT' });
    expect(dbMock.userSession.updateMany).not.toHaveBeenCalled();
  });

  it('rate-limits disable attempts per user', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('dis-rl'));
    dbMock.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 10; i++) {
      expect((await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }))).status).toBe(404);
    }
    expect((await disablePost(req(path, 'POST', { password: 'pw', code: '123456' }))).status).toBe(429);
  });

  it('also accepts an unused recovery code to disable', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('user-recovery-disable'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);

    const res = await disablePost(req(path, 'POST', {
      password: 'pw',
      code: account.recoveryCodes[0].toLowerCase(),
    }));
    expect(res.status).toBe(200);
    expect(dbMock.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-recovery-disable',
        twoFactorEnabled: true,
        twoFactorSecret: account.stored,
      },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });
    expect(dbMock.userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-recovery-disable', revokedAt: null, id: { not: 'sess-current' } },
      data: { revokedAt: expect.any(Date) },
    });
  });
});

describe('POST /api/auth/2fa/recovery-codes', () => {
  const path = '/api/auth/2fa/recovery-codes';

  it('returns 401 without a session', async () => {
    const res = await recoveryPost(req(path, 'POST', { code: '123456' }));
    expect(res.status).toBe(401);
  });

  it('rejects non-TOTP input before touching the database', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-user-1'));
    expect((await recoveryPost(req(path, 'POST', { code: 'ABCDE-FGHJK' }))).status).toBe(400);
    expect((await recoveryPost(req(path, 'POST', { code: '12345' }))).status).toBe(400);
    expect((await recoveryPost(req(path, 'POST', { code: '123456', extra: 1 }))).status).toBe(400);
    expect(dbMock.user.findUnique).not.toHaveBeenCalled();
  });

  it('returns 404 when the user is missing', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-user-2'));
    const res = await recoveryPost(req(path, 'POST', { code: '123456' }));
    expect(res.status).toBe(404);
  });

  it('requires 2FA to be enabled and the payload to be readable', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-user-3'));
    dbMock.user.findUnique.mockResolvedValueOnce({
      twoFactorEnabled: false,
      twoFactorSecret: null,
    });
    const disabled = await recoveryPost(req(path, 'POST', { code: '123456' }));
    expect(disabled.status).toBe(400);
    expect(await disabled.json()).toMatchObject({ code: 'NOT_ENABLED' });

    dbMock.user.findUnique.mockResolvedValueOnce({
      twoFactorEnabled: true,
      twoFactorSecret: 'corrupt',
    });
    const corrupt = await recoveryPost(req(path, 'POST', { code: '123456' }));
    expect(corrupt.status).toBe(500);
    expect(await corrupt.json()).toMatchObject({ code: 'TWO_FACTOR_UNAVAILABLE' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('rejects an invalid TOTP code', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-user-4'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    const stale = generateTotpCode(account.secret, totpStepAt() + 100);
    const res = await recoveryPost(req(path, 'POST', { code: stale }));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: 'INVALID_CODE' });
    expect(dbMock.user.updateMany).not.toHaveBeenCalled();
  });

  it('replaces reachable recovery codes with a fresh hashed set', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-user-5'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    const code = generateTotpCode(account.secret, totpStepAt());

    const res = await recoveryPost(req(path, 'POST', { code }));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const body = await res.json();
    expect(body.recoveryCodes).toHaveLength(8);
    expect(new Set(body.recoveryCodes).size).toBe(8);
    for (const recoveryCode of body.recoveryCodes) {
      expect(recoveryCode).toMatch(RECOVERY_CODE_RE);
    }

    expect(dbMock.user.update).not.toHaveBeenCalled();
    const updateArg = dbMock.user.updateMany.mock.calls[0][0];
    expect(updateArg.where).toEqual({
      id: 'rc-user-5',
      twoFactorEnabled: true,
      twoFactorSecret: account.stored,
    });
    expect(updateArg.data).not.toHaveProperty('twoFactorEnabled');
    const stored = decryptTwoFactorPayload(updateArg.data.twoFactorSecret);
    expect(stored?.secret).toBe(account.secret);
    expect(stored?.recoveryCodeHashes).toEqual(body.recoveryCodes.map(hashRecoveryCode));
    for (const oldHash of account.hashes) {
      expect(stored?.recoveryCodeHashes).not.toContain(oldHash);
    }
  });

  it('returns 409 when a concurrent disable cleared the secret first', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-conflict'));
    const account = enabledUser();
    dbMock.user.findUnique.mockResolvedValue(account.user);
    dbMock.user.updateMany.mockResolvedValueOnce({ count: 0 });
    const code = generateTotpCode(account.secret, totpStepAt());
    const res = await recoveryPost(req(path, 'POST', { code }));
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ code: 'CONFLICT' });
  });

  it('rate-limits recovery-code regeneration per user', async () => {
    vi.mocked(getServerSession).mockResolvedValue(signedIn('rc-rl'));
    dbMock.user.findUnique.mockResolvedValue(null);
    for (let i = 0; i < 5; i++) {
      expect((await recoveryPost(req(path, 'POST', { code: '123456' }))).status).toBe(404);
    }
    expect((await recoveryPost(req(path, 'POST', { code: '123456' }))).status).toBe(429);
  });
});
