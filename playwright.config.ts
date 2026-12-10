import { defineConfig, devices } from '@playwright/test';

/**
 * E2E smoke configuration (OPS-02).
 *
 * CI runs the built standalone server on a dedicated port. Locally, set
 * `E2E_BASE_URL` to reuse an already-running dev server, e.g.
 * `E2E_BASE_URL=http://localhost:3000 npm run e2e`.
 */
const port = Number(process.env.E2E_PORT ?? 3100);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list']],
  // One shared admin session per run: the admin login route allows only
  // 5 attempts/minute/IP, and per-spec logins hit that limit once another
  // admin test was added.
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // The service worker's first-install claim can reload the page mid-audit;
    // E2E checks the online app, so keep the worker out of the way.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node scripts/start-e2e-server.mjs',
        url: `${baseURL}/en`,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
