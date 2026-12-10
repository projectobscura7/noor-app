import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from './auth-state';

/**
 * Admin gate + dashboard. The E2E server wrapper supplies deterministic
 * ADMIN_PASSWORD/ADMIN_SECRET values and a migrated database for the stats.
 * Global setup signs in once and shares the session with the signed-in group.
 */
const PASSWORD = process.env.ADMIN_PASSWORD ?? 'e2e-admin-password-123';

test.describe('without an admin session', () => {
  // These tests exercise the gate and the login flow itself, so they must
  // start from a clean context rather than the shared admin session.
  test.use({ storageState: { cookies: [], origins: [] } });

  test('clears a stale local admin flag when the cookie is missing', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        'noor-admin-auth',
        JSON.stringify({
          state: { isAuthenticated: true, sidebarOpen: true, activeSection: 'dashboard' },
          version: 1,
        })
      );
    });

    await page.goto('/en/admin');

    await expect
      .poll(async () =>
        page.evaluate(() => {
          const raw = localStorage.getItem('noor-admin-auth');
          if (!raw) return false;
          const parsed = JSON.parse(raw) as { state?: { isAuthenticated?: boolean } };
          return parsed.state?.isAuthenticated;
        })
      )
      .toBe(false);

    await expect(page.locator('#password')).toBeVisible();
    await expect(page.getByText('Content Items')).toHaveCount(0);
  });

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

test.describe('with the shared admin session', () => {
  test.use({ storageState: ADMIN_STATE });

  test('creates a draft text entry in the Dhikr library', async ({ page }) => {
    await page.goto('/en/admin');
    await expect(page.getByText('Content Items')).toBeVisible();

    await page.getByRole('button', { name: 'Dhikr', exact: true }).click();
    await expect(page.getByText('Dhikr library')).toBeVisible();
    await page.getByRole('button', { name: 'Add content' }).click();

    await page.getByRole('button', { name: 'text', exact: true }).click();
    const title = `E2E draft ${Date.now()}`;
    await page.locator('#dhikr-title').fill(title);
    await page.locator('#dhikr-translation').fill('A draft reading entry for E2E.');
    await page.getByLabel('Published').click();
    await page.getByRole('button', { name: 'Create content' }).click();

    await expect(page.getByText(title)).toBeVisible();
    await expect(page.getByText('Draft').first()).toBeVisible();

    await page.getByRole('button', { name: `Delete ${title}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test('renders one mobile drawer navigation and closes after navigation', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/en/admin');
    await expect(page.getByText('Content Items')).toBeVisible();

    await page.getByRole('button', { name: 'Menu' }).click();
    const drawer = page.getByRole('dialog');
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole('navigation')).toHaveCount(1);
    await expect(drawer.getByRole('button', { name: 'Close' })).toBeVisible();

    await drawer.getByRole('button', { name: 'Media', exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page.getByText('Drop files here or click to upload')).toBeVisible();
  });
});
