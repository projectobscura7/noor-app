import { afterEach, describe, expect, it, vi } from 'vitest';
import { appCommit, appEnvironment, appRelease } from '@/lib/app-release';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('appCommit / appRelease', () => {
  it('returns undefined when no commit variable is set', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_RELEASE', '');
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    vi.stubEnv('GITHUB_SHA', '');
    expect(appCommit()).toBeUndefined();
    expect(appRelease()).toBeUndefined();
  });

  it('prefers NEXT_PUBLIC_APP_RELEASE, then Vercel, then GITHUB_SHA', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_RELEASE', '');
    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', 'vercel-sha-1234567890');
    vi.stubEnv('GITHUB_SHA', 'github-sha-abcdef123456');
    expect(appCommit()).toBe('vercel-sha-1234567890');

    vi.stubEnv('NEXT_PUBLIC_APP_RELEASE', 'manual-release');
    expect(appCommit()).toBe('manual-release');

    vi.stubEnv('VERCEL_GIT_COMMIT_SHA', '');
    expect(appCommit()).toBe('manual-release');
  });

  it('formats release as noor@<first 12 chars>', () => {
    vi.stubEnv('NEXT_PUBLIC_APP_RELEASE', 'abcdef1234567890');
    expect(appRelease()).toBe('noor@abcdef123456');
  });
});

describe('appEnvironment', () => {
  it('prefers the explicit SENTRY env, then Vercel env, then NODE_ENV', () => {
    vi.stubEnv('NEXT_PUBLIC_SENTRY_ENVIRONMENT', '');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect(appEnvironment()).toBe('preview');

    vi.stubEnv('NEXT_PUBLIC_SENTRY_ENVIRONMENT', 'staging');
    expect(appEnvironment()).toBe('staging');

    vi.stubEnv('NEXT_PUBLIC_SENTRY_ENVIRONMENT', '');
    vi.stubEnv('VERCEL_ENV', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(appEnvironment()).toBe('production');
  });
});
