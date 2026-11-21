/**
 * Admin auth tests (Phase D5) — covers the Phase A4 hardening:
 * signed + expiring tokens, timing-safe comparison, and production lockdown.
 *
 * The module captures credentials at import time, so each case re-imports it
 * after stubbing env vars.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { createHmac } from 'node:crypto';

const TEST_SECRET = 'unit-test-secret';
const TEST_PASSWORD = 'unit-test-password';

async function loadAdminAuth() {
  vi.resetModules();
  vi.stubEnv('ADMIN_PASSWORD', TEST_PASSWORD);
  vi.stubEnv('ADMIN_SECRET', TEST_SECRET);
  return import('@/lib/admin-auth');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('admin credentials', () => {
  it('issues a signed token for the correct password only', async () => {
    const { validateAdminPassword, verifyAdminToken } = await loadAdminAuth();

    const token = validateAdminPassword(TEST_PASSWORD);
    expect(token).toMatch(/^noor\.\d+\.[0-9a-f]{64}$/);
    expect(verifyAdminToken(token as string)).toBe(true);

    expect(validateAdminPassword('wrong-password')).toBeNull();
    expect(validateAdminPassword('')).toBeNull();
    // Near-miss must not pass a prefix comparison
    expect(validateAdminPassword(TEST_PASSWORD.slice(0, -1))).toBeNull();
  });

  it('rejects tampered, malformed and expired tokens', async () => {
    const { validateAdminPassword, verifyAdminToken } = await loadAdminAuth();
    const token = validateAdminPassword(TEST_PASSWORD) as string;

    // Tampered signature — flip the last hex digit to a *different* value
    // (hardcoding '0' would be a no-op whenever the signature ends in '0')
    const lastChar = token.slice(-1);
    expect(verifyAdminToken(`${token.slice(0, -1)}${lastChar === '0' ? '1' : '0'}`)).toBe(false);
    // Tampered expiry (signature no longer matches)
    const [prefix, expStr, sig] = [token.slice(0, 5), ...token.slice(5).split('.')];
    expect(verifyAdminToken(`${prefix}${Number(expStr) + 60_000}.${sig}`)).toBe(false);
    // Missing prefix / wrong shape
    expect(verifyAdminToken('garbage')).toBe(false);
    expect(verifyAdminToken('noor.onlyonepart')).toBe(false);
    // Non-numeric expiry
    expect(verifyAdminToken(`noor.notanumber.${sig}`)).toBe(false);

    // Correctly signed but already expired
    const pastExp = Date.now() - 1000;
    const expiredSig = createHmac('sha256', TEST_SECRET)
      .update(`${pastExp}.1`)
      .digest('hex');
    expect(verifyAdminToken(`noor.${pastExp}.${expiredSig}`)).toBe(false);

    // Signed with the wrong key
    const foreignSig = createHmac('sha256', 'other-secret')
      .update(`${expStr}.1`)
      .digest('hex');
    expect(verifyAdminToken(`noor.${expStr}.${foreignSig}`)).toBe(false);
  });

  it('accepts the HttpOnly session cookie through checkAdminAuth', async () => {
    const { validateAdminPassword, checkAdminAuth, ADMIN_SESSION_COOKIE } =
      await loadAdminAuth();
    const token = validateAdminPassword(TEST_PASSWORD) as string;
    const request = (cookie?: string) =>
      ({
        headers: new Headers(),
        cookies: {
          get: (name: string) =>
            cookie && name === ADMIN_SESSION_COOKIE ? { value: cookie } : undefined,
        },
      }) as never;

    expect(checkAdminAuth(request(token))).toBe(true);
    expect(checkAdminAuth(request('garbage'))).toBe(false);
    expect(checkAdminAuth(request())).toBe(false);
  });

  it('rejects tokens issued under a different ADMIN_TOKEN_VERSION', async () => {
    vi.resetModules();
    vi.stubEnv('ADMIN_PASSWORD', TEST_PASSWORD);
    vi.stubEnv('ADMIN_SECRET', TEST_SECRET);
    vi.stubEnv('ADMIN_TOKEN_VERSION', '1');
    const first = await import('@/lib/admin-auth');
    const token = first.issueAdminToken();

    vi.resetModules();
    vi.stubEnv('ADMIN_TOKEN_VERSION', '2');
    const second = await import('@/lib/admin-auth');
    expect(second.verifyAdminToken(token)).toBe(false);
  });

  it('accepts a Bearer token through checkAdminAuth and rejects others', async () => {
    const { validateAdminPassword, checkAdminAuth } = await loadAdminAuth();
    const token = validateAdminPassword(TEST_PASSWORD) as string;
    const request = (authorization?: string) =>
      ({ headers: new Headers(authorization ? { authorization } : {}) }) as never;

    expect(checkAdminAuth(request(`Bearer ${token}`))).toBe(true);
    expect(checkAdminAuth(request(token))).toBe(false);
    expect(checkAdminAuth(request('Bearer not-a-token'))).toBe(false);
    expect(checkAdminAuth(request())).toBe(false);
  });
});

describe('production lockdown', () => {
  it('disables admin access entirely when env credentials are absent', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_PASSWORD', '');
    vi.stubEnv('ADMIN_SECRET', '');
    const { validateAdminPassword, checkAdminAuth, issueAdminToken, verifyAdminToken } =
      await import('@/lib/admin-auth');

    // No fallback to the historical default password
    expect(validateAdminPassword('noor2024')).toBeNull();
    expect(validateAdminPassword('')).toBeNull();
    expect(checkAdminAuth({ headers: new Headers() } as never)).toBe(false);
    expect(verifyAdminToken(issueAdminToken())).toBe(false);
  });

  it('treats template placeholders as unset credentials', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_PASSWORD', 'change-me');
    vi.stubEnv('ADMIN_SECRET', 'change-me-too');
    const { validateAdminPassword, checkAdminAuth, issueAdminToken, verifyAdminToken } =
      await import('@/lib/admin-auth');

    expect(validateAdminPassword('change-me')).toBeNull();
    expect(validateAdminPassword('change-me-too')).toBeNull();
    expect(checkAdminAuth({ headers: new Headers() } as never)).toBe(false);
    expect(verifyAdminToken(issueAdminToken())).toBe(false);
  });

  it('rejects the historical hardcoded fallback credentials', async () => {
    vi.resetModules();
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ADMIN_PASSWORD', 'noor2024');
    vi.stubEnv('ADMIN_SECRET', 'noor-admin-token');
    const { validateAdminPassword, checkAdminAuth, issueAdminToken, verifyAdminToken } =
      await import('@/lib/admin-auth');

    expect(validateAdminPassword('noor2024')).toBeNull();
    expect(checkAdminAuth({ headers: new Headers() } as never)).toBe(false);
    expect(verifyAdminToken(issueAdminToken())).toBe(false);
  });
});
