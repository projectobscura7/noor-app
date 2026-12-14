import { expect, test } from '@playwright/test';
import { ADMIN_STATE } from './auth-state';

/**
 * With no external analytics provider configured, the admin dashboard still
 * shows real database totals and links to the feedback inbox when open
 * feedback exists.
 */
test.use({ storageState: ADMIN_STATE });

test('dashboard shows platform totals and links to the feedback inbox', async ({ page }) => {
  // Ensure there is at least one open feedback item for the link to appear.
  const created = await page.request.post('/api/feedback', {
    data: {
      type: 'GENERAL',
      title: `Dashboard link check ${Date.now()}`,
      content: 'Verifies the dashboard review link.',
    },
  });
  expect(created.status()).toBe(200);
  const { id } = (await created.json()) as { id: string };

  try {
    await page.goto('/en/admin');
    await expect(page.getByText('Content Items')).toBeVisible();

    await expect(page.getByText('Platform Activity')).toBeVisible();
    await expect(page.getByText('Database totals', { exact: true })).toBeVisible();
    await expect(page.getByText('Registered Users')).toBeVisible();
    await expect(page.getByText('Bookmarks', { exact: true })).toBeVisible();
    await expect(page.getByText('Verses Read')).toBeVisible();
    await expect(page.getByText('External analytics providers are not configured')).toBeVisible();

    await page.getByRole('button', { name: /Review feedback/ }).click();
    await expect(page.getByRole('heading', { name: 'Feedback Inbox', level: 1 })).toBeVisible();
  } finally {
    await page.request.delete(`/api/admin/feedback/${id}`);
  }
});
