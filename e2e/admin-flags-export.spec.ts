import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from './auth-state';

/**
 * Admin surfaces that shipped without E2E coverage: the feature-flag kill
 * switches and the users CSV export. The shared admin session comes from
 * global-setup.ts, so no spec spends an admin-login rate-limit attempt.
 */
const USER_EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e@noor.test';

test.use({ storageState: ADMIN_STATE });

test.describe('admin feature flags and export', () => {
  test('toggles the prayer-reminder kill switch and the public API follows', async ({ page }) => {
    await page.goto('/en/admin');
    await expect(page.getByText('Content Items')).toBeVisible();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByText('Feature Flags')).toBeVisible();

    const toggle = page.getByRole('switch', { name: 'Prayer reminders' });

    try {
      await expect(toggle).toHaveAttribute('aria-checked', 'true');

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByText('overridden')).toBeVisible();

      // The admin PATCH clears the server flag cache immediately, so the
      // public endpoint must reflect the kill switch on the next request.
      await expect
        .poll(async () => {
          const res = await page.request.get('/api/features');
          const body = (await res.json()) as { flags: { push_reminders: boolean } };
          return body.flags.push_reminders;
        })
        .toBe(false);
    } finally {
      // Restore through the API so a UI failure cannot leave the shared E2E
      // database with the flag disabled. Idempotent when it is already on.
      await page.request.patch('/api/admin/features', {
        data: { key: 'push_reminders', enabled: true },
      });
    }

    // A reload proves the database value persisted, not just the client cache.
    await page.reload();
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('switch', { name: 'Prayer reminders' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
  });

  test('exports the users CSV from the Users screen', async ({ page }) => {
    await page.goto('/en/admin');
    await expect(page.getByText('Content Items')).toBeVisible();
    await page.getByRole('button', { name: 'Users', exact: true }).click();

    const exportButton = page.getByRole('button', { name: 'Export CSV' });
    await expect(exportButton).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(/^noor-users-\d{4}-\d{2}-\d{2}\.csv$/);
    const filePath = await download.path();
    expect(filePath).not.toBeNull();

    const csv = readFileSync(filePath!, 'utf8');
    expect(csv).toContain('id,email,name,provider,email_verified');
    expect(csv).toContain(USER_EMAIL);
  });
});
