import { expect, test } from '@playwright/test';

/**
 * Public-route smoke tests (OPS-02).
 *
 * These guard the four highest-traffic entry points against build, routing and
 * rendering regressions. Deeper flows (auth, bookmark sync) stay in unit/API
 * tests until an authenticated E2E fixture exists.
 */
const routes = [
  { path: '/en', title: /Noor/, name: 'English landing page' },
  { path: '/en/quran', title: /Quran/i, name: 'Quran' },
  { path: '/en/prayer-times', title: /Prayer Times/i, name: 'Prayer times' },
  { path: '/en/dhikr', title: /Dhikr/i, name: 'Dhikr counter' },
  { path: '/en/login', title: /Login/i, name: 'Login' },
] as const;

for (const route of routes) {
  test(`${route.name} responds 200 with its document title`, async ({ page }) => {
    const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(route.title);
  });
}

test('login page renders the credential form', async ({ page }) => {
  await page.goto('/en/login');

  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#password')).toBeVisible();
});
