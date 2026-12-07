import { expect, test } from '@playwright/test';

/**
 * Dynamic Library (ebooks): server-side search, facets, sort and pagination.
 * The E2E database is seeded with 26 deterministic books by prepare-db.mjs.
 */

const SEARCH_PLACEHOLDER = 'Search books by title, author or description...';

async function openLibrary(page: import('@playwright/test').Page) {
  await page.goto('/en/ebooks', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await expect(page.getByTestId('ebook-card').first()).toBeVisible({ timeout: 15_000 });
}

test('paginates, searches and filters the dynamic catalog', async ({ page }) => {
  await openLibrary(page);

  await expect(page.getByText(/26 books available/).first()).toBeVisible();
  await expect(page.getByTestId('ebook-card')).toHaveCount(24);
  await expect(page.getByTestId('ebook-featured-card')).toHaveCount(3);

  await page.getByRole('button', { name: /Load more/ }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(26);
  await expect(page.getByRole('button', { name: /Load more/ })).toHaveCount(0);

  // Search across the DB (title, author or description).
  await page.getByPlaceholder(SEARCH_PLACEHOLDER).fill('E2E Book 26');
  await expect(page.getByTestId('ebook-card')).toHaveCount(1);
  await expect(page.getByTestId('ebook-featured-card')).toHaveCount(0);
  await expect(page.getByText(/1 books available/).first()).toBeVisible();

  // Returning to the original filter restores the previously loaded pages.
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(26);

  // Category panel (counts are computed over the search/language subset).
  await expect(page.getByRole('group', { name: 'Filters' })).toBeVisible();
  const categoryTrigger = page.getByRole('button', { name: /^Filter by category:/ });
  await categoryTrigger.click();
  await page.getByRole('menuitemradio', { name: /^E2E Hadith/ }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(10);
  await expect(page.getByText(/10 books available/).first()).toBeVisible();

  await categoryTrigger.click();
  await page.getByRole('menuitemradio', { name: /^All categories/ }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(26);

  // Language panel (legacy "Azeri" rows normalize to `az`).
  const languageTrigger = page.getByRole('button', { name: /^Filter by language:/ });
  await languageTrigger.click();
  await page.getByRole('menuitemradio', { name: /^Azərbaycan/ }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(8);
  await expect(page.getByText(/8 books available/).first()).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(26);

  // Empty state and reset.
  await page.getByPlaceholder(SEARCH_PLACEHOLDER).fill('no-such-book-xyz');
  await expect(page.getByText('No books match your filters')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(page.getByTestId('ebook-card')).toHaveCount(26);
});

test('keeps the Library title clear of the phone edge and scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openLibrary(page);

  const title = page.getByRole('heading', { name: 'Islamic Library' });
  const box = await title.boundingBox();
  expect(box).not.toBeNull();
  expect(box?.x ?? 0).toBeGreaterThanOrEqual(16);

  const metrics = await page.locator('[data-library-scroll]').evaluate((element) => ({
    overflowY: getComputedStyle(element).overflowY,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
  }));
  expect(metrics.overflowY).toBe('auto');
  expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
});

test('sorts by newest, title and downloads', async ({ page }) => {
  await openLibrary(page);

  await expect(page.getByTestId('ebook-card').first()).toContainText('E2E Book 26');

  await page.getByRole('combobox', { name: 'Sort by' }).click();
  await page.getByRole('option', { name: 'Title A-Z' }).click();
  await expect(page.getByTestId('ebook-card').first()).toContainText('E2E Book 01');

  await page.getByRole('combobox', { name: 'Sort by' }).click();
  await page.getByRole('option', { name: 'Most downloaded' }).click();
  await expect(page.getByTestId('ebook-card').first()).toContainText('E2E Book 01');
});

test('shows a load error with a working retry instead of static content', async ({ page }) => {
  await page.route('**/api/ebooks**', async (route) => {
    await route.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Database not available' }),
    });
  });

  await page.goto('/en/ebooks', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not load the library' })
  ).toBeVisible();
  await page.unroute('**/api/ebooks**');

  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(page.getByTestId('ebook-card').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('ebook-card')).toHaveCount(24);
});
