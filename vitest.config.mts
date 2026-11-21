/**
 * Vitest configuration (Phase D5 — docs/BACKEND-AUDIT.md §10).
 *
 * Unit tests cover the pure backend logic that has no network or DB dependency:
 * sanitizers/allowlists (security), the rate limiter, admin token signing,
 * cache headers, the KV layer, the structured logger and verse selection.
 *
 * Environment is `node` (no DOM needed) and the `@/*` alias mirrors tsconfig so
 * tests import modules exactly as the routes do.
 */
import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    restoreMocks: true,
    clearMocks: true,
    /**
     * Deterministic env for every suite:
     *  - admin credentials: routes are tested against known values (the module
     *    reads them at import time),
     *  - LOG_LEVEL=error keeps the structured logger quiet during tests,
     *  - the Upstash vars are blanked so the L2 cache/limiter stay in-memory.
     */
    env: {
      ADMIN_PASSWORD: 'test-admin-password',
      ADMIN_SECRET: 'test-admin-secret',
      NEXTAUTH_SECRET: 'test-nextauth-secret',
      LOG_LEVEL: 'error',
      // Tests simulate a single trusted proxy (they set x-forwarded-for per
      // case so rate-limit buckets do not collide across suites).
      TRUSTED_PROXY_COUNT: '1',
      UPSTASH_REDIS_REST_URL: '',
      UPSTASH_REDIS_REST_TOKEN: '',
    },
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
});
