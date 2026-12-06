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
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    restoreMocks: true,
    clearMocks: true,
    /**
     * Deterministic env for every suite:
     *  - admin credentials: routes are tested against known values (the module
     *    reads them at import time),
     *  - LOG_LEVEL=error keeps the structured logger quiet during tests,
     *  - the Upstash vars are blanked so the L2 cache/limiter stay in-memory.
     */
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      include: ['src/lib/**/*.ts', 'src/app/api/**/*.ts'],
      exclude: [
        'src/**/__tests__/**',
        'src/**/*.test.ts',
        'src/lib/i18n/locales/**',
        'src/lib/ebooks-static.ts',
        'src/lib/verse-of-the-day.ts',
        'src/lib/quran-types.ts',
        'src/lib/postgres-migration.ts',
      ],
      /**
       * Baseline measured 2026-12-02 (Node 24): lines 86.02, statements 83.78,
       * functions 78.93, branches 78.50 after the jsdom hook suites. The floors
       * sit ~5 points lower so Node/platform variance cannot make CI flaky.
       * The 80% lib/API target is met on statements and lines.
       */
      thresholds: {
        lines: 80,
        statements: 78,
        functions: 73,
        branches: 73,
      },
    },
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
