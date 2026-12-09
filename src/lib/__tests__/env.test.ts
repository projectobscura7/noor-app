import { describe, expect, it, vi } from 'vitest';
import {
  EnvValidationError,
  assertValidEnv,
  getAppUrl,
  isPlaceholderValue,
  validateEnv,
  type Env,
} from '@/lib/env';

const validProd: Env = {
  NODE_ENV: 'production',
  NEXTAUTH_SECRET: 'a'.repeat(64),
  ADMIN_SECRET: 'b'.repeat(64),
  ADMIN_PASSWORD: 'a-long-admin-passphrase',
  NEXTAUTH_URL: 'https://noor.example.org',
  NEXT_PUBLIC_SITE_URL: 'https://noor.example.org',
  EMAIL_FROM: 'Noor <noreply@noor.example.org>',
  RESEND_API_KEY: 're_live_1234567890',
  DATABASE_URL: 'postgresql://user:pass@db.example.org:5432/noor',
  TRUSTED_PROXY_COUNT: '1',
};

describe('environment validation', () => {
  it('accepts a fully configured production environment', () => {
    const result = validateEnv(validProd);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('rejects template placeholders and localhost URLs in production', () => {
    const cases: Array<[string, string]> = [
      ['NEXTAUTH_SECRET', 'change-me-as-well'],
      ['ADMIN_SECRET', 'change-me-too'],
      ['ADMIN_PASSWORD', 'change-me'],
      ['NEXTAUTH_URL', 'http://localhost:3000'],
      ['EMAIL_FROM', 'Noor <noreply@yourdomain.com>'],
      ['RESEND_API_KEY', 'placeholder'],
    ];

    for (const [key, value] of cases) {
      const result = validateEnv({ ...validProd, [key]: value });
      expect(result.ok, key).toBe(false);
      expect(result.errors, key).toContain(key);
    }
  });

  it('requires EMAIL_FROM to contain a valid sender address', () => {
    expect(validateEnv({ ...validProd, EMAIL_FROM: 'Noor' }).ok).toBe(false);
    expect(validateEnv({ ...validProd, EMAIL_FROM: 'noreply@noor.example.org' }).ok).toBe(true);
  });

  it('requires both Resend values in production', () => {
    const result = validateEnv({ ...validProd, RESEND_API_KEY: '', EMAIL_FROM: '' });
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining(['RESEND_API_KEY', 'EMAIL_FROM']));
  });

  it('warns about Resend testing senders without aborting startup', () => {
    const result = validateEnv({
      ...validProd,
      EMAIL_FROM: 'Noor <onboarding@resend.dev>',
    });
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings.join(' ')).toMatch(/testing sender/i);

    const dev = validateEnv({
      NODE_ENV: 'development',
      EMAIL_FROM: 'Noor <onboarding@resend.dev>',
      RESEND_API_KEY: 're_test',
    });
    expect(dev.warnings.join(' ')).toMatch(/testing sender/i);
  });

  it('warns when only one VAPID key is configured', () => {
    const prod = validateEnv({ ...validProd, VAPID_PUBLIC_KEY: 'pub' });
    expect(prod.ok).toBe(true);
    expect(prod.warnings.join(' ')).toMatch(/VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY/);

    const dev = validateEnv({ NODE_ENV: 'development', VAPID_PRIVATE_KEY: 'priv' });
    expect(dev.warnings.join(' ')).toMatch(/VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY/);
  });

  it('falls back to NEXTAUTH_URL when NEXT_PUBLIC_SITE_URL is omitted', () => {
    const withoutSiteUrl: Env = { ...validProd };
    delete withoutSiteUrl.NEXT_PUBLIC_SITE_URL;
    const result = validateEnv(withoutSiteUrl);
    expect(result.ok).toBe(true);
    expect(getAppUrl(withoutSiteUrl)).toBe('https://noor.example.org');
  });

  it('requires an explicit proxy trust policy outside Vercel', () => {
    const withoutTrust = { ...validProd };
    delete withoutTrust.TRUSTED_PROXY_COUNT;
    const result = validateEnv(withoutTrust);
    expect(result.ok).toBe(false);
    expect(result.errors).toContain('TRUSTED_PROXY_COUNT');

    // Vercel's edge sanitizes X-Forwarded-For, so one hop is implied.
    expect(validateEnv({ ...withoutTrust, VERCEL: '1' }).ok).toBe(true);
  });

  it('warns but does not abort in development', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const result = validateEnv({
      NODE_ENV: 'development',
      ADMIN_PASSWORD: '',
      ADMIN_SECRET: '',
      NEXTAUTH_SECRET: '',
      RESEND_API_KEY: '',
      EMAIL_FROM: '',
    });

    expect(result.ok).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(() => assertValidEnv({
      NODE_ENV: 'development',
      NEXTAUTH_SECRET: 'change-me',
    })).not.toThrow();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('throws a variable-only error when production config is invalid', () => {
    expect(() =>
      assertValidEnv({ ...validProd, NEXTAUTH_SECRET: 'change-me' })
    ).toThrow(EnvValidationError);

    try {
      assertValidEnv({ ...validProd, ADMIN_SECRET: '' });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError);
      expect((error as EnvValidationError).variables).toContain('ADMIN_SECRET');
      // The message must never include the secret value.
      expect(String(error)).not.toContain('a'.repeat(64));
    }
  });

  it('recognises empty and template values', () => {
    expect(isPlaceholderValue(undefined)).toBe(true);
    expect(isPlaceholderValue('')).toBe(true);
    expect(isPlaceholderValue('change-me-too')).toBe(true);
    expect(isPlaceholderValue('Noor <noreply@yourdomain.com>')).toBe(true);
    expect(isPlaceholderValue('a-real-64-character-secret-value-...................')).toBe(false);
  });

  it('normalizes the public app URL', () => {
    expect(getAppUrl({ NEXT_PUBLIC_SITE_URL: 'https://noor.app///' })).toBe('https://noor.app');
    expect(getAppUrl({})).toBe('http://localhost:3000');
  });

  it('does not warn or validate in the test environment', () => {
    const result = validateEnv({ NODE_ENV: 'test' });
    expect(result).toEqual({ ok: true, errors: [], warnings: [] });
  });
});
