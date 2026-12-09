import { expect, test } from '@playwright/test';

/**
 * Download Center honesty checks: cancelling an offline download must never
 * surface the success toast or a "downloaded" badge.
 */
test('cancelling a translation download reports cancellation, not success', async ({ page }) => {
  // Open the Download Center directly; no real translation/Arabic data is
  // cached in a fresh browser context.
  await page.addInitScript(() => {
    localStorage.setItem(
      'quran-app-storage',
      JSON.stringify({ state: { currentView: 'download-center' }, version: 2 })
    );
  });

  // Hold every surah proxy request so the download stays in flight until the
  // Cancel button aborts it.
  await page.route(/\/api\/quran\/surah\?path=/, async () => {
    // Intentionally never fulfilled: the abort controller must end the wait.
  });

  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const center = page.locator('[data-download-center]');
  await expect(center).toBeVisible({ timeout: 10_000 });

  await center.getByRole('button', { name: 'Download', exact: true }).first().click();
  const cancel = center.getByRole('button', { name: 'Cancel', exact: true }).first();
  await expect(cancel).toBeVisible({ timeout: 10_000 });

  await cancel.click();

  await expect(page.getByText('Download cancelled').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Translation downloaded successfully!')).toHaveCount(0);
  await expect(center.getByText('Downloaded', { exact: true })).toHaveCount(0);
});
