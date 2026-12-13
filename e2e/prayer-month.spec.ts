import { expect, test } from '@playwright/test';

/**
 * The prayer-times card switches between today's tiles and a month-long
 * timetable computed locally from the selected method and location.
 */
test('prayer times switch between today and the monthly timetable', async ({ page }) => {
  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });

  // The card appears once timings are available (API, cache or local).
  await expect(page.getByText("Today's Prayer Times")).toBeVisible({ timeout: 20_000 });

  await page.getByRole('button', { name: 'Month', exact: true }).click();

  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Fajr' })).toBeVisible();

  const rows = table.locator('tbody tr');
  expect(await rows.count()).toBeGreaterThanOrEqual(28);

  // Navigate to the next month and back.
  const label = page.locator('#prayer-month-label');
  const firstMonth = await label.textContent();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(label).not.toHaveText(firstMonth ?? '');
  expect(await rows.count()).toBeGreaterThanOrEqual(28);

  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(label).toHaveText(firstMonth ?? '');

  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByText("Today's Prayer Times")).toBeVisible();
});
