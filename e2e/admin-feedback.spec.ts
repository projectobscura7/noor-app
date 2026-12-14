import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from './auth-state';

/**
 * Admin feedback inbox: a submission through the public feedback endpoint
 * appears in the admin panel, can be triaged and survives a reload.
 *
 * The shared admin session comes from global-setup.ts, so no spec spends an
 * admin-login rate-limit attempt.
 */
test.use({ storageState: ADMIN_STATE });

test('triages a new feedback item from the admin inbox', async ({ page }) => {
  const title = `E2E feedback ${Date.now()}`;
  const created = await page.request.post('/api/feedback', {
    data: { type: 'BUG', title, content: 'Something broke on the calendar page' },
  });
  expect(created.status()).toBe(200);

  await page.goto('/en/admin');
  await expect(page.getByText('Content Items')).toBeVisible();
  await page.getByRole('button', { name: 'Feedback', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Feedback Inbox', level: 1 })).toBeVisible();

  // Search narrows the inbox to the freshly submitted item.
  const search = page.getByPlaceholder('Search feedback...');
  await search.fill(title);
  await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 10_000 });

  // Triage: mark resolved from the per-item status select.
  const select = page.getByLabel(`Status for ${title}`);
  await expect(select).toHaveValue('OPEN');
  await select.selectOption('RESOLVED');
  await expect(page.getByText('Feedback updated').first()).toBeVisible();
  await expect(select).toHaveValue('RESOLVED');

  // Reload proves the status persisted in the database. The admin store
  // remembers the active section, so the inbox is shown again directly.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Feedback Inbox', level: 1 })).toBeVisible();
  await page.getByPlaceholder('Search feedback...').fill(title);
  await expect(page.getByLabel(`Status for ${title}`)).toHaveValue('RESOLVED');

  // Delete the item so the shared E2E database stays clean.
  await page.getByRole('button', { name: `Delete feedback: ${title}` }).click();
  await expect(page.getByText('Feedback deleted').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: title })).toHaveCount(0);
});
