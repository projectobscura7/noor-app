import { expect, test } from '@playwright/test';

/**
 * Admin gate + dashboard. The E2E server wrapper supplies deterministic
 * ADMIN_PASSWORD/ADMIN_SECRET values and a migrated database for the stats.
 */
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'e2e-admin-password-123';

test.describe('admin panel', () => {
  test('signs in with the admin password, loads the dashboard and logs out', async ({ page }) => {
    await page.goto('/en/admin');

    await expect(page.getByText('Noor Admin')).toBeVisible();
    await page.locator('#password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();

    // The dashboard issues /api/admin/stats with the HttpOnly admin cookie.
    await expect(page.getByText('Content Items')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();

    await page.getByRole('button', { name: 'Logout' }).click();
    await expect(page.getByText('Noor Admin')).toBeVisible();
    await expect(page.locator('#password')).toBeVisible();
  });
});
