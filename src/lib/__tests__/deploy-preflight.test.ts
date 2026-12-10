import { describe, expect, it } from 'vitest';
import { runDeployPreflight } from '@/lib/deploy-preflight';

const VAPID_PUBLIC = Buffer.alloc(65, 1).toString('base64url');
const VAPID_PRIVATE = Buffer.alloc(32, 2).toString('base64url');

function validEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NEXTAUTH_SECRET: 's'.repeat(40),
    ADMIN_SECRET: 'a'.repeat(40),
    ADMIN_PASSWORD: 'correct-horse-battery-staple',
    NEXTAUTH_URL: 'https://noor.app',
    NEXT_PUBLIC_SITE_URL: 'https://noor.app',
    EMAIL_FROM: 'Noor <noreply@noor.app>',
    RESEND_API_KEY: 're_live_test_key',
    TRUSTED_PROXY_COUNT: '1',
    DATABASE_URL: 'postgresql://noor:secret@127.0.0.1:5433/noor',
    VAPID_PUBLIC_KEY: VAPID_PUBLIC,
    VAPID_PRIVATE_KEY: VAPID_PRIVATE,
    VAPID_SUBJECT: 'mailto:ops@noor.app',
    ...overrides,
  };
}

describe('runDeployPreflight', () => {
  it('passes a complete production environment', () => {
    const result = runDeployPreflight(validEnv());
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.appUrl).toBe('https://noor.app');
  });

  it('flags missing and placeholder required secrets', () => {
    expect(runDeployPreflight(validEnv({ NEXTAUTH_SECRET: undefined })).errors).toContain(
      'NEXTAUTH_SECRET'
    );
    expect(
      runDeployPreflight(validEnv({ ADMIN_PASSWORD: 'change-me-please' })).errors
    ).toContain('ADMIN_PASSWORD');
    expect(
      runDeployPreflight(validEnv({ NEXTAUTH_URL: 'http://localhost:3000' })).errors
    ).toContain('NEXTAUTH_URL');
  });

  it('requires a parseable postgres DATABASE_URL', () => {
    expect(runDeployPreflight(validEnv({ DATABASE_URL: undefined })).errors).toContain(
      'DATABASE_URL (required)'
    );
    expect(
      runDeployPreflight(validEnv({ DATABASE_URL: 'mysql://noor@127.0.0.1/noor' })).errors
    ).toContain('DATABASE_URL (must be a postgresql:// URL)');
    expect(runDeployPreflight(validEnv({ DATABASE_URL: 'not a url' })).errors).toContain(
      'DATABASE_URL (must be a postgresql:// URL)'
    );
  });

  it('accepts a deployment without Web Push and warns about it', () => {
    const env = validEnv();
    delete (env as Record<string, string | undefined>).VAPID_PUBLIC_KEY;
    delete (env as Record<string, string | undefined>).VAPID_PRIVATE_KEY;
    delete (env as Record<string, string | undefined>).VAPID_SUBJECT;

    const result = runDeployPreflight(env);
    expect(result.ok).toBe(true);
    expect(result.warnings.join(' ')).toMatch(/Web Push reminders stay disabled/);
  });

  it('treats a partial or malformed VAPID pair as an error', () => {
    const env = validEnv();
    delete (env as Record<string, string | undefined>).VAPID_PRIVATE_KEY;
    expect(runDeployPreflight(env).errors.join(' ')).toMatch(/VAPID/);

    expect(
      runDeployPreflight(validEnv({ VAPID_PUBLIC_KEY: 'short' })).errors
    ).toContain('VAPID_PUBLIC_KEY (must decode to a 65-byte P-256 public key)');
    expect(
      runDeployPreflight(validEnv({ VAPID_PRIVATE_KEY: 'short' })).errors
    ).toContain('VAPID_PRIVATE_KEY (must decode to a 32-byte P-256 scalar)');
    expect(
      runDeployPreflight(validEnv({ VAPID_SUBJECT: 'ops@noor.app' })).errors
    ).toContain('VAPID_SUBJECT (must start with mailto: or https://)');
  });

  it('rejects a short dispatch secret', () => {
    expect(
      runDeployPreflight(validEnv({ PUSH_DISPATCH_SECRET: 'too-short' })).errors
    ).toContain('PUSH_DISPATCH_SECRET (must be at least 32 characters)');
    expect(
      runDeployPreflight(
        validEnv({ PUSH_DISPATCH_SECRET: 'd'.repeat(40) })
      ).ok
    ).toBe(true);
  });

  it('requires both Upstash values when either is set', () => {
    expect(
      runDeployPreflight(validEnv({ UPSTASH_REDIS_REST_URL: 'https://redis.example' })).errors
    ).toContain('UPSTASH_REDIS_REST_URL/TOKEN (set both or neither)');
    expect(
      runDeployPreflight(
        validEnv({
          UPSTASH_REDIS_REST_URL: 'https://redis.example',
          UPSTASH_REDIS_REST_TOKEN: 'token',
        })
      ).ok
    ).toBe(true);
  });

  it('never includes secret values in its output', () => {
    const result = runDeployPreflight(
      validEnv({ NEXTAUTH_SECRET: undefined, ADMIN_PASSWORD: 'super-secret-value' })
    );
    const output = [...result.errors, ...result.warnings].join(' ');
    expect(output).not.toContain('super-secret-value');
    expect(output).not.toContain('re_live_test_key');
  });
});
