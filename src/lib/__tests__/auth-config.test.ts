/**
 * NextAuth configuration tests — credential login, OAuth account linking,
 * JWT/session callbacks and server-side session revocation.
 *
 * The DB, password hashing, rate limiter and session utilities are mocked, so
 * these tests exercise the security-critical branching in `lib/auth.ts`
 * without a database or Next.js runtime.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  decryptTwoFactorPayload,
  encryptTwoFactorPayload,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  totpStepAt,
} from '@/lib/two-factor';

const h = vi.hoisted(() => {
  // OAuth providers are registered only when both credentials exist; give the
  // suite dummy values so the profile-mapping tests can reach them.
  process.env.GOOGLE_CLIENT_ID = 'test-google-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-google-secret';
  process.env.GITHUB_CLIENT_ID = 'test-github-id';
  process.env.GITHUB_CLIENT_SECRET = 'test-github-secret';
  function model() {
    return {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    };
  }
  return {
    user: model(),
    userSession: model(),
    verifyPassword: vi.fn(),
    getDummyPasswordHash: vi.fn(),
    checkRateLimit: vi.fn(),
    getClientIp: vi.fn(),
    getClientInfo: vi.fn(),
    createUserSession: vi.fn(),
    getServerSession: vi.fn(),
  };
});

vi.mock('@/lib/db', () => ({
  getDb: () => ({ user: h.user, userSession: h.userSession }),
}));
vi.mock('@/lib/password', () => ({
  verifyPassword: h.verifyPassword,
  getDummyPasswordHash: h.getDummyPasswordHash,
}));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: h.checkRateLimit,
  getClientIp: h.getClientIp,
}));
vi.mock('@/lib/session-utils', () => ({
  getClientInfo: h.getClientInfo,
  createUserSession: h.createUserSession,
}));
vi.mock('next-auth', () => ({
  getServerSession: h.getServerSession,
}));

import { authOptions, getSessionUserId } from '@/lib/auth';

type CredentialsAuthorize = (
  credentials: Record<string, string> | undefined,
  req: unknown
) => Promise<Record<string, unknown> | null>;

// next-auth provider factories keep the caller's configuration under
// `options`; the top-level functions are the built-in defaults.
const credentials = authOptions.providers[0] as unknown as {
  options: { authorize: CredentialsAuthorize };
};
const google = authOptions.providers[1] as unknown as {
  options: { profile: (profile: Record<string, unknown>) => Record<string, unknown> };
};
const github = authOptions.providers[2] as unknown as {
  options: { profile: (profile: Record<string, unknown>) => Record<string, unknown> };
};

const authorize = credentials.options.authorize;

const callbacks = authOptions.callbacks!;
const events = authOptions.events!;

const verifiedUser = {
  id: 'user-1',
  email: 'user@example.com',
  name: 'User',
  image: null,
  emailVerified: new Date('2026-01-01T00:00:00Z'),
  passwordHash: 'scrypt-hash',
  provider: null,
  providerAccountId: null,
};

beforeEach(() => {
  h.user.findUnique.mockReset().mockResolvedValue(null);
  h.user.create.mockReset().mockResolvedValue({ id: 'new-user' });
  h.user.update.mockReset().mockResolvedValue({});
  h.user.updateMany.mockReset().mockResolvedValue({ count: 1 });
  h.userSession.updateMany.mockReset().mockResolvedValue({ count: 0 });
  h.verifyPassword.mockReset().mockResolvedValue(false);
  h.getDummyPasswordHash.mockReset().mockResolvedValue('dummy-hash');
  h.checkRateLimit.mockReset().mockResolvedValue(true);
  h.getClientIp.mockReset().mockReturnValue('203.0.113.9');
  h.getClientInfo.mockReset().mockReturnValue({
    ip: '203.0.113.9',
    userAgent: 'UA',
    deviceInfo: 'Chrome on Windows 10/11 (Desktop)',
  });
  h.createUserSession.mockReset().mockResolvedValue('session-1');
  h.getServerSession.mockReset().mockResolvedValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('credentials authorize', () => {
  it('rejects missing credentials without touching the database', async () => {
    expect(await authorize(undefined, undefined)).toBeNull();
    expect(await authorize({ email: '', password: 'x' }, undefined)).toBeNull();
    expect(await authorize({ email: 'a@b.co' }, undefined)).toBeNull();
    expect(h.user.findUnique).not.toHaveBeenCalled();
  });

  it('throws the rate-limit sentinel when the login bucket is exhausted', async () => {
    h.checkRateLimit.mockResolvedValue(false);
    await expect(authorize({ email: 'a@b.co', password: 'pw' }, {})).rejects.toThrow('RATE_LIMIT');
    expect(h.user.findUnique).not.toHaveBeenCalled();
  });

  it('normalizes the email and computes a successful login', async () => {
    h.user.findUnique.mockResolvedValue(verifiedUser);
    h.verifyPassword.mockResolvedValue(true);

    const result = await authorize(
      { email: '  User@Example.COM ', password: 'pw', rememberMe: 'true' },
      {}
    );

    expect(h.user.findUnique).toHaveBeenCalledWith({ where: { email: 'user@example.com' } });
    expect(h.checkRateLimit).toHaveBeenCalledWith('login:203.0.113.9', { limit: 10 });
    expect(h.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { lastLoginAt: expect.any(Date), rememberMe: true },
    });
    expect(h.createUserSession).toHaveBeenCalledWith(
      'user-1',
      { ip: '203.0.113.9', userAgent: 'UA', deviceInfo: 'Chrome on Windows 10/11 (Desktop)' },
      true
    );
    expect(result).toMatchObject({
      id: 'user-1',
      email: 'user@example.com',
      emailVerified: verifiedUser.emailVerified,
      rememberMe: true,
      sessionId: 'session-1',
    });
  });

  it('treats rememberMe=on as true and anything else as false', async () => {
    h.user.findUnique.mockResolvedValue(verifiedUser);
    h.verifyPassword.mockResolvedValue(true);

    await authorize({ email: 'user@example.com', password: 'pw', rememberMe: 'on' }, {});
    expect(h.user.update.mock.calls[0][0].data.rememberMe).toBe(true);

    await authorize({ email: 'user@example.com', password: 'pw', rememberMe: 'no' }, {});
    expect(h.user.update.mock.calls[1][0].data.rememberMe).toBe(false);
  });

  it('verifies the dummy hash for an unknown account (timing parity)', async () => {
    h.verifyPassword.mockResolvedValue(false);
    expect(await authorize({ email: 'ghost@example.com', password: 'pw' }, {})).toBeNull();
    expect(h.getDummyPasswordHash).toHaveBeenCalledTimes(1);
    expect(h.verifyPassword).toHaveBeenCalledWith('pw', 'dummy-hash');
  });

  it('rejects a wrong password and a password-less social account', async () => {
    h.user.findUnique.mockResolvedValueOnce(verifiedUser);
    h.verifyPassword.mockResolvedValueOnce(false);
    expect(await authorize({ email: 'user@example.com', password: 'nope' }, {})).toBeNull();

    h.user.findUnique.mockResolvedValueOnce({ ...verifiedUser, passwordHash: null });
    // Even if the hash technically matched, no stored password means no login.
    h.verifyPassword.mockResolvedValueOnce(true);
    expect(await authorize({ email: 'user@example.com', password: 'pw' }, {})).toBeNull();
    expect(h.user.update).not.toHaveBeenCalled();
  });

  it('surfaces EMAIL_NOT_VERIFIED as a sentinel error', async () => {
    h.user.findUnique.mockResolvedValue({ ...verifiedUser, emailVerified: null });
    h.verifyPassword.mockResolvedValue(true);
    await expect(authorize({ email: 'user@example.com', password: 'pw' }, {})).rejects.toThrow(
      'EMAIL_NOT_VERIFIED'
    );
    expect(h.user.update).not.toHaveBeenCalled();
  });

  it('revokes a session created while 2FA was switched on concurrently', async () => {
    // authorize() read the user before 2FA was enabled; the post-insert
    // re-read sees the new flag and must revoke the just-created session.
    h.user.findUnique
      .mockResolvedValueOnce(verifiedUser)
      .mockResolvedValueOnce({ twoFactorEnabled: true });
    h.verifyPassword.mockResolvedValue(true);

    await expect(
      authorize({ email: 'user@example.com', password: 'pw' }, {})
    ).rejects.toThrow('TWO_FACTOR_REQUIRED');

    expect(h.createUserSession).toHaveBeenCalledTimes(1);
    expect(h.userSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(h.user.findUnique).toHaveBeenNthCalledWith(2, {
      where: { id: 'user-1' },
      select: { twoFactorEnabled: true },
    });
  });

  it('returns null and logs on an unexpected database failure', async () => {
    h.user.findUnique.mockRejectedValue(new Error('db down'));
    expect(await authorize({ email: 'user@example.com', password: 'pw' }, {})).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });
});

describe('credentials authorize — two-factor authentication', () => {
  function buildTwoFactorUser(overrides: Record<string, unknown> = {}) {
    const secret = generateTotpSecret();
    const recoveryCodes = generateRecoveryCodes(3);
    const recoveryCodeHashes = recoveryCodes.map(hashRecoveryCode);
    const stored = encryptTwoFactorPayload({ secret, recoveryCodeHashes });
    return {
      secret,
      recoveryCodes,
      recoveryCodeHashes,
      stored,
      user: {
        ...verifiedUser,
        twoFactorEnabled: true,
        twoFactorSecret: stored,
        ...overrides,
      },
    };
  }

  it('requires a second factor before creating a session or updating login metadata', async () => {
    const { user } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(true);

    await expect(
      authorize({ email: 'user@example.com', password: 'pw' }, {})
    ).rejects.toThrow('TWO_FACTOR_REQUIRED');
    expect(h.user.update).not.toHaveBeenCalled();
    expect(h.createUserSession).not.toHaveBeenCalled();
  });

  it('rejects an invalid code without touching the account', async () => {
    const { user, secret } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(true);
    const staleCode = generateTotpCode(secret, totpStepAt() + 100);

    await expect(
      authorize({ email: 'user@example.com', password: 'pw', twoFactorCode: staleCode }, {})
    ).rejects.toThrow('INVALID_TWO_FACTOR_CODE');
    expect(h.user.update).not.toHaveBeenCalled();
    expect(h.createUserSession).not.toHaveBeenCalled();
  });

  it('fails closed when the stored payload is missing or unreadable', async () => {
    h.verifyPassword.mockResolvedValue(true);

    h.user.findUnique.mockResolvedValueOnce({ ...verifiedUser, twoFactorEnabled: true, twoFactorSecret: null });
    await expect(
      authorize({ email: 'user@example.com', password: 'pw', twoFactorCode: '123456' }, {})
    ).rejects.toThrow('INVALID_TWO_FACTOR_CODE');

    h.user.findUnique.mockResolvedValueOnce({
      ...verifiedUser,
      twoFactorEnabled: true,
      twoFactorSecret: 'not-a-valid-payload',
    });
    await expect(
      authorize({ email: 'user@example.com', password: 'pw', twoFactorCode: '123456' }, {})
    ).rejects.toThrow('INVALID_TWO_FACTOR_CODE');

    expect(h.user.update).not.toHaveBeenCalled();
    expect(h.createUserSession).not.toHaveBeenCalled();
  });

  it('accepts a valid TOTP code and completes the login', async () => {
    const { user, secret } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(true);
    const code = generateTotpCode(secret, totpStepAt());

    const result = await authorize(
      { email: 'user@example.com', password: 'pw', twoFactorCode: code },
      {}
    );

    expect(result).toMatchObject({ id: 'user-1', sessionId: 'session-1' });
    expect(h.checkRateLimit).toHaveBeenCalledWith('2fa:login:user-1', {
      limit: 10,
      windowMs: 5 * 60_000,
    });
    expect(h.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { lastLoginAt: expect.any(Date), rememberMe: false },
    });
    expect(h.createUserSession).toHaveBeenCalledTimes(1);
    expect(h.user.updateMany).not.toHaveBeenCalled();
  });

  it('consumes a recovery code exactly once', async () => {
    const { user, secret, recoveryCodes, recoveryCodeHashes } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(true);
    h.user.updateMany.mockResolvedValue({ count: 1 });

    const result = await authorize(
      { email: 'user@example.com', password: 'pw', twoFactorCode: recoveryCodes[0].toLowerCase() },
      {}
    );
    expect(result).toMatchObject({ id: 'user-1', sessionId: 'session-1' });

    const updateArgs = h.user.updateMany.mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: 'user-1', twoFactorSecret: user.twoFactorSecret });
    const updated = decryptTwoFactorPayload(updateArgs.data.twoFactorSecret);
    expect(updated?.secret).toBe(secret);
    expect(updated?.recoveryCodeHashes).toEqual(recoveryCodeHashes.slice(1));
    expect(updated?.recoveryCodeHashes).not.toContain(recoveryCodeHashes[0]);
    expect(h.createUserSession).toHaveBeenCalledTimes(1);
    expect(h.user.update).toHaveBeenCalledTimes(1);

    // A concurrent login that already spent the code wins; this request fails
    // without updating login metadata or creating a session.
    h.user.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(
      authorize(
        { email: 'user@example.com', password: 'pw', twoFactorCode: recoveryCodes[1] },
        {}
      )
    ).rejects.toThrow('INVALID_TWO_FACTOR_CODE');
    expect(h.user.update).toHaveBeenCalledTimes(1);
    expect(h.createUserSession).toHaveBeenCalledTimes(1);
  });

  it('checks the password before revealing that a second factor is required', async () => {
    const { user } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(false);

    expect(await authorize({ email: 'user@example.com', password: 'wrong' }, {})).toBeNull();
    // Only the IP login bucket was consulted; the per-user 2FA bucket was not.
    expect(h.checkRateLimit).toHaveBeenCalledTimes(1);
    expect(h.createUserSession).not.toHaveBeenCalled();
  });

  it('rate-limits second-factor attempts per user', async () => {
    const { user, secret } = buildTwoFactorUser();
    h.user.findUnique.mockResolvedValue(user);
    h.verifyPassword.mockResolvedValue(true);
    // First call is the IP login bucket, second is the per-user 2FA bucket.
    h.checkRateLimit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(
      authorize(
        { email: 'user@example.com', password: 'pw', twoFactorCode: generateTotpCode(secret, totpStepAt()) },
        {}
      )
    ).rejects.toThrow('RATE_LIMIT');
    expect(h.user.update).not.toHaveBeenCalled();
    expect(h.createUserSession).not.toHaveBeenCalled();
  });
});

describe('OAuth profile mapping', () => {
  it('maps a Google profile and derives emailVerified', () => {
    expect(
      google.options.profile({
        sub: 'google-1',
        email: 'g@example.com',
        email_verified: true,
        name: 'G',
        picture: 'https://img/g.png',
      })
    ).toEqual({
      id: 'google-1',
      email: 'g@example.com',
      name: 'G',
      image: 'https://img/g.png',
      emailVerified: expect.any(Date),
      provider: 'google',
      providerAccountId: 'google-1',
    });
    expect(
      google.options.profile({ sub: 'google-2', email: 'g2@example.com', email_verified: false })
    ).toMatchObject({ emailVerified: null, name: undefined });
  });

  it('maps a GitHub profile with login fallbacks', () => {
    expect(
      github.options.profile({
        id: 42,
        login: 'octo',
        email: null,
        name: null,
        avatar_url: 'https://img/octo.png',
        verified: false,
      })
    ).toEqual({
      id: '42',
      email: '',
      name: 'octo',
      image: 'https://img/octo.png',
      emailVerified: null,
      provider: 'github',
      providerAccountId: '42',
    });
  });
});

describe('signIn callback (OAuth account linking)', () => {
  const account = { provider: 'google', providerAccountId: 'google-1' };

  it('accepts credentials without a DB lookup', async () => {
    const result = await callbacks.signIn!({
      user: { email: 'user@example.com' },
      account: { provider: 'credentials', providerAccountId: 'x' },
    } as never);
    expect(result).toBe(true);
    expect(h.user.findUnique).not.toHaveBeenCalled();
  });

  it('rejects an account whose email belongs to another provider', async () => {
    h.user.findUnique.mockResolvedValue({ ...verifiedUser, provider: 'github' });
    const result = await callbacks.signIn!({
      user: { email: 'user@example.com', emailVerified: new Date() },
      account,
    } as never);
    expect(result).toBe(false);
    expect(h.user.update).not.toHaveBeenCalled();
  });

  it('rejects OAuth sign-in for an account with two-factor enabled', async () => {
    h.user.findUnique.mockResolvedValue({ ...verifiedUser, twoFactorEnabled: true });
    const result = await callbacks.signIn!({
      user: { email: 'user@example.com', emailVerified: new Date() },
      account,
    } as never);
    // A dedicated error param so the login page can explain the 2FA block
    // instead of showing the generic "verify your email" message.
    expect(result).toBe('/login?error=TwoFactorRequired');
    expect(h.user.update).not.toHaveBeenCalled();
    expect(h.createUserSession).not.toHaveBeenCalled();
  });

  it('links an existing verified account, keeps the password and re-keys the user id', async () => {
    h.user.findUnique.mockResolvedValue(verifiedUser);
    const linkedAt = new Date();
    const user = { email: 'user@example.com', name: null, image: null, emailVerified: linkedAt };

    const result = await callbacks.signIn!({ user, account } as never);

    expect(result).toBe(true);
    const update = h.user.update.mock.calls[0][0];
    expect(update.where).toEqual({ id: 'user-1' });
    expect(update.data.provider).toBe('google');
    expect(update.data.providerAccountId).toBe('google-1');
    expect(update.data.emailVerified).toBe(linkedAt);
    expect(update.data).not.toHaveProperty('passwordHash');
    expect((user as { id?: string }).id).toBe('user-1');
    expect((user as { sessionId?: string }).sessionId).toBe('session-1');
  });

  it('clears the password when linking an unverified password account', async () => {
    h.user.findUnique.mockResolvedValue({ ...verifiedUser, emailVerified: null });
    const verifiedAt = new Date();
    await callbacks.signIn!({
      user: { email: 'user@example.com', emailVerified: verifiedAt },
      account,
    } as never);
    expect(h.user.update.mock.calls[0][0].data.passwordHash).toBeNull();
    expect(h.user.update.mock.calls[0][0].data.emailVerified).toBe(verifiedAt);
  });

  it('creates a user on first OAuth login', async () => {
    h.user.findUnique.mockResolvedValue(null);
    const verifiedAt = new Date();
    const user = {
      email: 'new@example.com',
      name: 'New',
      image: 'https://img/new.png',
      emailVerified: verifiedAt,
    };

    const result = await callbacks.signIn!({ user, account } as never);

    expect(result).toBe(true);
    expect(h.user.create).toHaveBeenCalledWith({
      data: {
        email: 'new@example.com',
        name: 'New',
        image: 'https://img/new.png',
        emailVerified: verifiedAt,
        provider: 'google',
        providerAccountId: 'google-1',
      },
    });
    expect((user as { id?: string }).id).toBe('new-user');
    expect((user as { sessionId?: string }).sessionId).toBe('session-1');
  });
});

describe('GitHub OAuth email verification', () => {
  const githubAccount = {
    provider: 'github',
    providerAccountId: '42',
    access_token: 'gho_token',
  };
  const googleAccount = { provider: 'google', providerAccountId: 'google-1' };
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function verifiedEmails(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  it('resolves and lowercases a provider-verified email before linking', async () => {
    h.user.findUnique.mockResolvedValue(null);
    fetchMock.mockResolvedValue(
      verifiedEmails([{ email: 'Octo@Example.com', primary: true, verified: true }])
    );

    const user = { email: null, name: 'Octo', image: null, emailVerified: null };
    const result = await callbacks.signIn!({ user, account: githubAccount } as never);

    expect(result).toBe(true);
    expect(h.user.findUnique).toHaveBeenCalledWith({ where: { email: 'octo@example.com' } });
    expect(h.user.create.mock.calls[0][0].data).toMatchObject({
      email: 'octo@example.com',
      emailVerified: expect.any(Date),
      provider: 'github',
      providerAccountId: '42',
    });
    expect(user.email).toBe('octo@example.com');
  });

  it('rejects a GitHub account with no verified email before touching the DB', async () => {
    fetchMock.mockResolvedValue(
      verifiedEmails([
        { email: 'unverified@example.com', primary: true, verified: false },
      ])
    );

    const result = await callbacks.signIn!({
      user: { email: 'unverified@example.com', emailVerified: null },
      account: githubAccount,
    } as never);

    expect(result).toBe(false);
    expect(h.user.findUnique).not.toHaveBeenCalled();
    expect(h.user.create).not.toHaveBeenCalled();
  });

  it('rejects Google sign-ins whose email is not attested', async () => {
    const result = await callbacks.signIn!({
      user: { email: 'unverified@example.com', emailVerified: null },
      account: googleAccount,
    } as never);

    expect(result).toBe(false);
    expect(h.user.findUnique).not.toHaveBeenCalled();
  });
});

describe('session lifetime', () => {
  it('uses a 30-day JWT ceiling so rememberMe sessions are not cut to 7 days', () => {
    // The DB UserSession row enforces 7 vs 30 days; the JWT must outlive the
    // longer value or "remember me" silently behaves like the default.
    expect(authOptions.session?.maxAge).toBe(30 * 24 * 60 * 60);
  });
});

describe('jwt callback', () => {
  const future = new Date(Date.now() + 60_000);

  it('copies the user profile into the token and enforces the session row', async () => {
    h.userSession.findUnique.mockResolvedValue({ revokedAt: null, expiresAt: future });
    const token = await callbacks.jwt!({
      token: {},
      user: {
        ...verifiedUser,
        emailVerified: verifiedUser.emailVerified,
        preferences: { theme: 'dark' },
        provider: 'google',
        providerAccountId: 'g1',
        rememberMe: true,
        createdAt: new Date('2025-01-01'),
        sessionId: 'session-1',
      },
    } as never);

    expect(token).toMatchObject({
      id: 'user-1',
      email: 'user@example.com',
      name: 'User',
      emailVerified: verifiedUser.emailVerified,
      preferences: { theme: 'dark' },
      provider: 'google',
      providerAccountId: 'g1',
      rememberMe: true,
      sessionId: 'session-1',
    });
    expect(typeof token.lastRevCheck).toBe('number');
    expect(h.userSession.findUnique).toHaveBeenCalledWith({
      where: { id: 'session-1' },
      select: { revokedAt: true, expiresAt: true },
    });
  });

  it('lets the account override the provider fields', async () => {
    const token = await callbacks.jwt!({
      token: { sessionId: null },
      account: { provider: 'github', providerAccountId: '7' },
    } as never);
    expect(token.provider).toBe('github');
    expect(token.providerAccountId).toBe('7');
  });

  it('applies a session update trigger', async () => {
    const token = await callbacks.jwt!({
      token: { sessionId: null, name: 'Old', image: null, preferences: null },
      trigger: 'update',
      session: { name: 'New', image: 'img', preferences: { lang: 'az' } },
    } as never);
    expect(token).toMatchObject({ name: 'New', image: 'img', preferences: { lang: 'az' } });
  });

  it('destroys the session when the DB row is missing, revoked or expired', async () => {
    for (const row of [null, { revokedAt: new Date(), expiresAt: future }, { revokedAt: null, expiresAt: new Date(0) }]) {
      h.userSession.findUnique.mockResolvedValue(row);
      const result = await callbacks.jwt!({ token: { sessionId: 'session-1' } } as never);
      expect(result).toBeNull();
    }
  });

  it('fails open when the revocation check throws', async () => {
    h.userSession.findUnique.mockRejectedValue(new Error('db down'));
    const token = await callbacks.jwt!({ token: { sessionId: 'session-1' } } as never);
    expect(token).toMatchObject({ sessionId: 'session-1' });
    expect(token.lastRevCheck).toBeUndefined();
  });

  it('throttles the revocation check to once a minute per session', async () => {
    const token = await callbacks.jwt!({
      token: { sessionId: 'session-1', lastRevCheck: Date.now() },
    } as never);
    expect(token).toMatchObject({ sessionId: 'session-1' });
    expect(h.userSession.findUnique).not.toHaveBeenCalled();
  });

  it('skips the DB entirely without a session id', async () => {
    await callbacks.jwt!({ token: {} } as never);
    expect(h.userSession.findUnique).not.toHaveBeenCalled();
  });
});

describe('session callback', () => {
  it('maps the token onto session.user', async () => {
    const session = await callbacks.session!({
      session: { user: {} },
      token: {
        id: 'user-1',
        email: 'user@example.com',
        name: 'User',
        image: null,
        emailVerified: null,
        preferences: { theme: 'dark' },
        provider: 'google',
        createdAt: new Date('2025-01-01'),
        sessionId: 'session-1',
      },
    } as never);

    expect(session.user).toMatchObject({
      id: 'user-1',
      email: 'user@example.com',
      name: 'User',
      provider: 'google',
      currentSessionId: 'session-1',
    });
  });
});

describe('signOut event', () => {
  it('revokes the server-side session row', async () => {
    await events.signOut!({ token: { sessionId: 'session-1' } } as never);
    expect(h.userSession.updateMany).toHaveBeenCalledWith({
      where: { id: 'session-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('is a no-op without a session id and never blocks logout on failure', async () => {
    await events.signOut!({ token: {} } as never);
    expect(h.userSession.updateMany).not.toHaveBeenCalled();

    h.userSession.updateMany.mockRejectedValue(new Error('db down'));
    await expect(events.signOut!({ token: { sessionId: 'session-1' } } as never)).resolves.toBeUndefined();
  });
});

describe('getSessionUserId', () => {
  it('returns the id from the server session, or null', async () => {
    h.getServerSession.mockResolvedValue({ user: { id: 'user-9' } });
    expect(await getSessionUserId()).toBe('user-9');

    h.getServerSession.mockResolvedValue(null);
    expect(await getSessionUserId()).toBeNull();
  });
});
