import { expect, test } from '@playwright/test';

/**
 * Reading plan flow: starting a plan persists it across reloads, Continue
 * opens the reader at the portion start, and marking days advances/ends the
 * plan. Each test gets a fresh browser context, so no stored plan leaks in.
 */
test.describe('reading plan', () => {
  test('starts, persists across reloads, and opens the portion', async ({ page }) => {
    await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

    await expect(page.getByText('Reading Plan').first()).toBeVisible();
    await page.getByRole('button', { name: '30 days', exact: true }).click();

    await expect(page.getByText('Day 1 of 30').first()).toBeVisible();
    await expect(page.getByText('Next portion').first()).toBeVisible();
    await expect(page.getByText(/Al-Fatihah/).first()).toBeVisible();

    // Persisted in the Quran store (zustand persist), not just component state.
    const stored = await page.evaluate(() => localStorage.getItem('quran-app-storage'));
    expect(stored).toContain('"readingPlan"');
    expect(stored).toContain('"planDays":30');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
    await expect(page.getByText('Day 1 of 30').first()).toBeVisible();

    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/quran$/);
  });

  test('marking a day advances the plan and ending returns to the picker', async ({ page }) => {
    await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

    await page.getByRole('button', { name: '60 days', exact: true }).click();
    await expect(page.getByText('Day 1 of 60').first()).toBeVisible();

    await page.getByRole('button', { name: 'Mark done', exact: true }).click();
    await expect(page.getByText('Day 2 of 60').first()).toBeVisible();

    await page.getByRole('button', { name: 'End', exact: true }).click();
    // The card returns to the plan picker.
    await expect(page.getByRole('button', { name: '30 days', exact: true })).toBeVisible();
    await expect(page.getByText(/Day \d+ of 60/)).toHaveCount(0);
  });
});
