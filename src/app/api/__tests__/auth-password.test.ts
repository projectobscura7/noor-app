/**
 * Auth password-reset / email-verification route integration tests.
 *
 * Same contract style as `public-routes.test.ts`: the handlers are imported and
 * executed directly with a mocked `@/lib/db` and mocked `@/lib/email`, so the
 * real validation, rate-limit configuration, token hashing, atomic-claim logic
 * and response shapes run without a database, mail provider or dev server.
 *
 * Every test uses its own `x-forwarded-for` address so the process-wide
 * in-memory rate-limit buckets (`@/lib/rate-limit`, in-memory because the
 * Upstash env vars are blanked in `vitest.config.ts`) never leak between tests.
 * The rate-limit tests intentionally reuse one address to exhaust a bucket.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHash } from 'crypto';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock, createModelMock } = await import('./test-db-mock');

  // These auth routes read the client through `getDb()` (not the legacy `db`
  // proxy) and need two models the shared default mock does not declare plus
  // `updateMany` for the atomic token claim.
  const model = () => ({ ...createModelMock(), updateMany: vi.fn(async () => ({ count: 1 })) });
  const user = model();
  const emailVerificationToken = model();
  const passwordResetToken = model();
  const userSession = model();
  const tx = { user, emailVerificationToken, passwordResetToken };
  const base = createDbMock();

  const db = {
    ...base.db,
    user,
    emailVerificationToken,
    passwordResetToken,
    userSession,
    $transaction: vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
  };

  return { ...base, db, getDb: () => db };
});

vi.mock('@/lib/email', () => ({
  sendPasswordResetEmail: vi.fn(async () => undefined),
  sendVerificationEmail: vi.fn(async () => undefined),
  sendWelcomeEmail: vi.fn(async () => undefined),
}));

import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { sendPasswordResetEmail, sendVerificationEmail, sendWelcomeEmail } from '@/lib/email';
import { POST as forgotPasswordPost } from '@/app/api/auth/forgot-password/route';
import { POST as resetPasswordPost } from '@/app/api/auth/reset-password/route';
import { POST as validateResetPost } from '@/app/api/auth/reset-password/validate/route';
import { POST as verifyEmailPost } from '@/app/api/auth/verify-email/route';
import { POST as sendVerificationPost } from '@/app/api/auth/send-verification/route';

type ModelMock = Record<
  'findMany' | 'findFirst' | 'findUnique' | 'create' | 'update' | 'updateMany' | 'upsert' | 'delete' | 'deleteMany' | 'count',
  ReturnType<typeof vi.fn>
>;

interface MockedDb {
  user: ModelMock;
  emailVerificationToken: ModelMock;
  passwordResetToken: ModelMock;
  userSession: ModelMock;
  $transaction: ReturnType<typeof vi.fn>;
}

/** The mocked client the route handlers receive from `getDb()`. */
function mockDb(): MockedDb {
  return getDb() as unknown as MockedDb;
}

type NextInit = ConstructorParameters<typeof NextRequest>[1];

function req(path: string, init: NextInit = {}): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, init);
}

let ipSequence = 0;

/** Unique TEST-NET-3 client address per test — isolates rate-limit buckets. */
function freshIp(): string {
  ipSequence += 1;
  return `203.0.113.${ipSequence}`;
}

function postJson(path: string, body: unknown, ip: string): NextRequest {
  return req(path, {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
  });
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function futureDate(ms = 60_000): Date {
  return new Date(Date.now() + ms);
}

function pastDate(ms = 60_000): Date {
  return new Date(Date.now() - ms);
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/auth/forgot-password', () => {
  it('rejects invalid/missing email and rate-limits at 3 per hour', async () => {
    const ip = freshIp();

    const invalid = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'not-an-email' }, ip));
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ error: 'Invalid email address' });

    const missing = await forgotPasswordPost(postJson('/api/auth/forgot-password', {}, ip));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'Invalid email address' });

    // Third call is still inside the 3/hour window.
    expect((await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'also-bad' }, ip))).status).toBe(400);

    // Fourth call is denied by the limiter.
    const limited = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'still-bad' }, ip));
    expect(limited.status).toBe(429);
    expect((await limited.json()).error).toBeTruthy();
  });

  it('returns 200 for an unknown email without creating a token (anti-enumeration)', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce(null);

    const res = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'ghost@example.com' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(mockDb().user.findUnique).toHaveBeenCalledWith({ where: { email: 'ghost@example.com' } });
    expect(mockDb().passwordResetToken.deleteMany).not.toHaveBeenCalled();
    expect(mockDb().passwordResetToken.create).not.toHaveBeenCalled();
    expect(vi.mocked(sendPasswordResetEmail)).not.toHaveBeenCalled();
  });

  it('treats a social-login account (passwordHash null) exactly like an unknown email', async () => {
    const ip = freshIp();

    mockDb().user.findUnique.mockResolvedValueOnce(null);
    const unknown = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'ghost@example.com' }, ip));
    const unknownBody = await unknown.text();

    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'social-1',
      email: 'social@example.com',
      name: 'Social',
      passwordHash: null,
    });
    const social = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'social@example.com' }, ip));
    const socialBody = await social.text();

    expect(unknown.status).toBe(200);
    expect(social.status).toBe(200);
    // Byte-identical: the response must not reveal the account exists.
    expect(socialBody).toBe(unknownBody);
    expect(JSON.parse(socialBody)).toEqual({ success: true });

    expect(mockDb().passwordResetToken.deleteMany).not.toHaveBeenCalled();
    expect(mockDb().passwordResetToken.create).not.toHaveBeenCalled();
    expect(vi.mocked(sendPasswordResetEmail)).not.toHaveBeenCalled();
  });

  it('stores a sha256 hash of the token and emails the plaintext link for a known user', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'known@example.com',
      name: 'Known',
      passwordHash: 'scrypt$aa$bb',
    });

    const res = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'known@example.com' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(mockDb().passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(mockDb().passwordResetToken.create).toHaveBeenCalledTimes(1);

    const createArgs = mockDb().passwordResetToken.create.mock.calls[0][0];
    expect(createArgs.data.email).toBe('known@example.com');
    expect(createArgs.data.userId).toBe('user-1');
    expect(createArgs.data.expires).toBeInstanceOf(Date);
    expect(createArgs.data.expires.getTime()).toBeGreaterThan(Date.now());

    const emailMock = vi.mocked(sendPasswordResetEmail);
    expect(emailMock).toHaveBeenCalledTimes(1);
    const [to, name, plaintext] = emailMock.mock.calls[0];
    expect(to).toBe('known@example.com');
    expect(name).toBe('Known');
    expect(typeof plaintext).toBe('string');
    // The DB never sees the plaintext token.
    expect(createArgs.data.token).toBe(sha256(plaintext));
    expect(createArgs.data.token).not.toBe(plaintext);
    expect(createArgs.data.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('stays 200 when the reset email fails (token row is already committed)', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'known@example.com',
      name: 'Known',
      passwordHash: 'scrypt$aa$bb',
    });
    vi.mocked(sendPasswordResetEmail).mockRejectedValueOnce(new Error('resend down'));

    const res = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'known@example.com' }, ip));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    // Development exposes the reset link whenever delivery fails.
    expect(typeof body.devResetUrl).toBe('string');
    expect(mockDb().passwordResetToken.create).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when the user lookup throws', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockRejectedValueOnce(new Error('db down'));

    const res = await forgotPasswordPost(postJson('/api/auth/forgot-password', { email: 'known@example.com' }, ip));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to send reset email' });
  });
});

describe('POST /api/auth/reset-password', () => {
  const NEW_PASSWORD = 'new-password-123';

  it('validates token/password and rate-limits at 10 per minute', async () => {
    const ip = freshIp();

    const missingToken = await resetPasswordPost(postJson('/api/auth/reset-password', { password: NEW_PASSWORD }, ip));
    expect(missingToken.status).toBe(400);
    expect(await missingToken.json()).toEqual({ error: 'Invalid token or password' });

    const shortPassword = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'tok', password: 'short' }, ip));
    expect(shortPassword.status).toBe(400);
    expect(await shortPassword.json()).toEqual({ error: 'Invalid token or password' });

    // Fill the 10/min window (these all fail validation but still consume hits).
    for (let i = 0; i < 8; i++) {
      expect((await resetPasswordPost(postJson('/api/auth/reset-password', {}, ip))).status).toBe(400);
    }

    const limited = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'tok', password: NEW_PASSWORD }, ip));
    expect(limited.status).toBe(429);
  });

  it('reports unknown, used and expired tokens with distinct messages', async () => {
    const ip = freshIp();

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce(null);
    const unknown = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'unknown', password: NEW_PASSWORD }, ip));
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'Invalid or expired reset link' });

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      used: true,
      expires: futureDate(),
    });
    const used = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'used', password: NEW_PASSWORD }, ip));
    expect(used.status).toBe(400);
    expect(await used.json()).toEqual({ error: 'This reset link has already been used' });

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'rt-2',
      userId: 'user-1',
      used: false,
      expires: pastDate(),
    });
    const expired = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'expired', password: NEW_PASSWORD }, ip));
    expect(expired.status).toBe(400);
    expect(await expired.json()).toEqual({ error: 'Reset link has expired. Request a new one.' });

    expect(mockDb().$transaction).not.toHaveBeenCalled();
  });

  it('returns 400 when the atomic claim loses the race (count 0)', async () => {
    const ip = freshIp();
    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
    });
    mockDb().passwordResetToken.updateMany.mockResolvedValueOnce({ count: 0 });

    const res = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'racy', password: NEW_PASSWORD }, ip));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Reset link has expired or was already used' });
    expect(mockDb().user.update).not.toHaveBeenCalled();
    expect(mockDb().userSession.updateMany).not.toHaveBeenCalled();
  });

  it('claims the token atomically, updates the password hash and revokes all sessions', async () => {
    const ip = freshIp();
    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
    });

    const res = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'plain-reset-token', password: NEW_PASSWORD }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Password reset successfully' });

    // The lookup is keyed by the sha256 of the submitted token, never plaintext.
    expect(mockDb().passwordResetToken.findUnique).toHaveBeenCalledWith({
      where: { token: sha256('plain-reset-token') },
    });

    expect(mockDb().passwordResetToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'rt-1', used: false, expires: { gt: expect.any(Date) } },
      data: { used: true },
    });

    expect(mockDb().user.update).toHaveBeenCalledTimes(1);
    const updateArgs = mockDb().user.update.mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: 'user-1' });
    expect(updateArgs.data.passwordHash).toMatch(/^scrypt\$/);
    expect(updateArgs.data.passwordHash).not.toBe(NEW_PASSWORD);
    expect(await verifyPassword(NEW_PASSWORD, updateArgs.data.passwordHash)).toBe(true);

    expect(mockDb().userSession.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('returns 500 when the transaction throws', async () => {
    const ip = freshIp();
    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({
      id: 'rt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
    });
    mockDb().$transaction.mockRejectedValueOnce(new Error('tx failed'));

    const res = await resetPasswordPost(postJson('/api/auth/reset-password', { token: 'plain-reset-token', password: NEW_PASSWORD }, ip));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to reset password' });
    expect(mockDb().userSession.updateMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/auth/reset-password/validate', () => {
  it('requires a string token and rate-limits at 10 per minute', async () => {
    const ip = freshIp();

    const missing = await validateResetPost(postJson('/api/auth/reset-password/validate', {}, ip));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'Invalid token' });

    const nonString = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 123 }, ip));
    expect(nonString.status).toBe(400);
    expect(await nonString.json()).toEqual({ error: 'Invalid token' });

    for (let i = 0; i < 8; i++) {
      expect((await validateResetPost(postJson('/api/auth/reset-password/validate', {}, ip))).status).toBe(400);
    }

    const limited = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'tok' }, ip));
    expect(limited.status).toBe(429);
  });

  it('reports unknown, used and expired tokens, and accepts a valid one', async () => {
    const ip = freshIp();

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce(null);
    const unknown = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'unknown' }, ip));
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'Invalid or expired reset link' });

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({ used: true, expires: futureDate() });
    const used = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'used' }, ip));
    expect(used.status).toBe(400);
    expect(await used.json()).toEqual({ error: 'This reset link has already been used' });

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({ used: false, expires: pastDate() });
    const expired = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'expired' }, ip));
    expect(expired.status).toBe(400);
    expect(await expired.json()).toEqual({ error: 'Reset link has expired. Request a new one.' });

    mockDb().passwordResetToken.findUnique.mockResolvedValueOnce({ used: false, expires: futureDate() });
    const valid = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'plain-reset-token' }, ip));
    expect(valid.status).toBe(200);
    expect(await valid.json()).toEqual({ success: true, valid: true });
    expect(mockDb().passwordResetToken.findUnique).toHaveBeenLastCalledWith({
      where: { token: sha256('plain-reset-token') },
    });
  });

  it('returns 500 when the token lookup throws', async () => {
    const ip = freshIp();
    mockDb().passwordResetToken.findUnique.mockRejectedValueOnce(new Error('db down'));

    const res = await validateResetPost(postJson('/api/auth/reset-password/validate', { token: 'tok' }, ip));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to validate reset token' });
  });
});

describe('POST /api/auth/verify-email', () => {
  it('rejects missing/non-string tokens and rate-limits at 10 per minute', async () => {
    const ip = freshIp();

    const missing = await verifyEmailPost(postJson('/api/auth/verify-email', {}, ip));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: 'Invalid token' });

    const nonString = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 42 }, ip));
    expect(nonString.status).toBe(400);
    expect(await nonString.json()).toEqual({ error: 'Invalid token' });

    for (let i = 0; i < 8; i++) {
      expect((await verifyEmailPost(postJson('/api/auth/verify-email', {}, ip))).status).toBe(400);
    }

    const limited = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'tok' }, ip));
    expect(limited.status).toBe(429);
  });

  it('reports unknown, used and expired tokens with distinct messages', async () => {
    const ip = freshIp();

    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce(null);
    const unknown = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'unknown' }, ip));
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({ error: 'Invalid or expired verification link' });

    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({ used: true, expires: futureDate() });
    const used = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'used' }, ip));
    expect(used.status).toBe(400);
    expect(await used.json()).toEqual({ error: 'This verification link has already been used' });

    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({ used: false, expires: pastDate() });
    const expired = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'expired' }, ip));
    expect(expired.status).toBe(400);
    expect(await expired.json()).toEqual({ error: 'Verification link has expired. Request a new one.' });

    expect(mockDb().$transaction).not.toHaveBeenCalled();
  });

  it('returns 400 when the atomic claim loses the race (count 0)', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
      user: { email: 'verified@example.com', name: 'Verified' },
    });
    mockDb().emailVerificationToken.updateMany.mockResolvedValueOnce({ count: 0 });

    const res = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'racy' }, ip));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Verification link has expired or was already used' });
    expect(mockDb().user.update).not.toHaveBeenCalled();
    expect(sendWelcomeEmail).not.toHaveBeenCalled();
  });

  it('claims the token atomically, marks the email verified and sends the welcome email', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
      user: { email: 'verified@example.com', name: 'Verified' },
    });

    const res = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'plain-verify-token' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Email verified successfully' });

    expect(mockDb().emailVerificationToken.findUnique).toHaveBeenCalledWith({
      where: { token: sha256('plain-verify-token') },
      include: { user: true },
    });
    expect(mockDb().emailVerificationToken.updateMany).toHaveBeenCalledWith({
      where: { id: 'vt-1', used: false, expires: { gt: expect.any(Date) } },
      data: { used: true },
    });
    expect(mockDb().user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { emailVerified: expect.any(Date) },
    });
    expect(vi.mocked(sendWelcomeEmail)).toHaveBeenCalledWith('verified@example.com', 'Verified');
  });

  it('stays 200 when the welcome email fails (the account is already verified)', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      userId: 'user-1',
      used: false,
      expires: futureDate(),
      user: { email: 'verified@example.com', name: 'Verified' },
    });
    vi.mocked(sendWelcomeEmail).mockRejectedValueOnce(new Error('resend down'));

    const res = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'plain-verify-token' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, message: 'Email verified successfully' });
    expect(mockDb().user.update).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when the token lookup throws', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockRejectedValueOnce(new Error('db down'));

    const res = await verifyEmailPost(postJson('/api/auth/verify-email', { token: 'tok' }, ip));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to verify email' });
  });
});

describe('POST /api/auth/send-verification', () => {
  it('requires email or token, rejects a malformed email and rate-limits at 3 per minute', async () => {
    const ip = freshIp();

    const neither = await sendVerificationPost(postJson('/api/auth/send-verification', {}, ip));
    expect(neither.status).toBe(400);
    expect(await neither.json()).toEqual({ error: 'Email or token required' });

    const malformed = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'not-an-email' }, ip));
    expect(malformed.status).toBe(400);
    expect(await malformed.json()).toEqual({ error: 'Invalid email address' });

    // Third call is still inside the 3/min window.
    expect((await sendVerificationPost(postJson('/api/auth/send-verification', {}, ip))).status).toBe(400);

    const limited = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'a@b.co' }, ip));
    expect(limited.status).toBe(429);
  });

  it('token path: rejects an unknown token', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce(null);

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { token: 'unknown' }, ip));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Invalid or expired token' });
    expect(mockDb().emailVerificationToken.update).not.toHaveBeenCalled();
  });

  it('token path: rejects an already-verified user', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      user: { email: 'done@example.com', name: 'Done', emailVerified: new Date() },
    });

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { token: 'tok' }, ip));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Email already verified' });
    expect(mockDb().emailVerificationToken.update).not.toHaveBeenCalled();
    expect(vi.mocked(sendVerificationEmail)).not.toHaveBeenCalled();
  });

  it('token path: rotates the token/expiry and emails the new plaintext link', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      user: { email: 'pending@example.com', name: 'Pending', emailVerified: null },
    });

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { token: 'old-token' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(mockDb().emailVerificationToken.update).toHaveBeenCalledTimes(1);
    const updateArgs = mockDb().emailVerificationToken.update.mock.calls[0][0];
    expect(updateArgs.where).toEqual({ id: 'vt-1' });
    expect(updateArgs.data.token).toMatch(/^[0-9a-f]{64}$/);
    expect(updateArgs.data.expires).toBeInstanceOf(Date);
    expect(updateArgs.data.expires.getTime()).toBeGreaterThan(Date.now());

    const emailMock = vi.mocked(sendVerificationEmail);
    expect(emailMock).toHaveBeenCalledTimes(1);
    const [to, name, plaintext] = emailMock.mock.calls[0];
    expect(to).toBe('pending@example.com');
    expect(name).toBe('Pending');
    expect(updateArgs.data.token).toBe(sha256(plaintext));
    expect(updateArgs.data.token).not.toBe(plaintext);
  });

  it('token path: stays 200 when the email fails', async () => {
    const ip = freshIp();
    mockDb().emailVerificationToken.findUnique.mockResolvedValueOnce({
      id: 'vt-1',
      user: { email: 'pending@example.com', name: 'Pending', emailVerified: null },
    });
    vi.mocked(sendVerificationEmail).mockRejectedValueOnce(new Error('resend down'));

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { token: 'old-token' }, ip));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(typeof body.devVerificationUrl).toBe('string');
    expect(mockDb().emailVerificationToken.update).toHaveBeenCalledTimes(1);
  });

  it('email path: returns 200 for an unknown user without creating a token (anti-enumeration)', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce(null);

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'ghost@example.com' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    expect(mockDb().user.findUnique).toHaveBeenCalledWith({ where: { email: 'ghost@example.com' } });
    expect(mockDb().emailVerificationToken.deleteMany).not.toHaveBeenCalled();
    expect(mockDb().emailVerificationToken.create).not.toHaveBeenCalled();
    expect(vi.mocked(sendVerificationEmail)).not.toHaveBeenCalled();
  });

  it('email path: rejects an already-verified user', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'done@example.com',
      name: 'Done',
      emailVerified: new Date(),
    });

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'done@example.com' }, ip));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'Email already verified' });
    expect(mockDb().emailVerificationToken.create).not.toHaveBeenCalled();
  });

  it('email path: rotates the token and emails the plaintext link', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'pending@example.com',
      name: 'Pending',
      emailVerified: null,
    });

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'Pending@Example.com' }, ip));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    // The lookup is case-normalized.
    expect(mockDb().user.findUnique).toHaveBeenCalledWith({ where: { email: 'pending@example.com' } });
    expect(mockDb().emailVerificationToken.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(mockDb().emailVerificationToken.create).toHaveBeenCalledTimes(1);

    const createArgs = mockDb().emailVerificationToken.create.mock.calls[0][0];
    expect(createArgs.data.email).toBe('pending@example.com');
    expect(createArgs.data.userId).toBe('user-1');
    expect(createArgs.data.expires).toBeInstanceOf(Date);
    expect(createArgs.data.expires.getTime()).toBeGreaterThan(Date.now());

    const emailMock = vi.mocked(sendVerificationEmail);
    expect(emailMock).toHaveBeenCalledTimes(1);
    const [to, name, plaintext] = emailMock.mock.calls[0];
    expect(to).toBe('pending@example.com');
    expect(name).toBe('Pending');
    expect(createArgs.data.token).toBe(sha256(plaintext));
    expect(createArgs.data.token).not.toBe(plaintext);
    expect(createArgs.data.token).toMatch(/^[0-9a-f]{64}$/);
  });

  it('email path: stays 200 when the email fails', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'pending@example.com',
      name: 'Pending',
      emailVerified: null,
    });
    vi.mocked(sendVerificationEmail).mockRejectedValueOnce(new Error('resend down'));

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'pending@example.com' }, ip));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(typeof body.devVerificationUrl).toBe('string');
    expect(mockDb().emailVerificationToken.create).toHaveBeenCalledTimes(1);
  });

  it('returns 500 when the user lookup throws', async () => {
    const ip = freshIp();
    mockDb().user.findUnique.mockRejectedValueOnce(new Error('db down'));

    const res = await sendVerificationPost(postJson('/api/auth/send-verification', { email: 'pending@example.com' }, ip));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to send verification email' });
  });
});
