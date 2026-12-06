import { expect, test } from '@playwright/test';

/**
 * Public Dhikr filter bar: one dropdown panel each for Language, Media type and
 * Category, plus Favorites/Featured quick filters and a reset. Type, Favorites
 * and Featured are instant client-side filters; Language and Category refetch.
 */
test('type filter groups sections and replaces the old tabs', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  // All types: one heading per non-empty section.
  await expect(page.getByRole('heading', { name: /^Audio/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Read/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Video/ })).toHaveCount(0);
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();

  const typeTrigger = page.getByRole('button', { name: /^Filter by type:/ });
  await typeTrigger.click();
  await expect(
    page.getByRole('menuitemradio', { name: /^All types/ })
  ).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('menuitemradio', { name: /^Video/ }).click();

  await expect(page.getByText('No video content yet.')).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Audio/ })).toHaveCount(0);
  await expect(typeTrigger).toHaveAccessibleName(/Video/);

  await typeTrigger.click();
  await page.getByRole('menuitemradio', { name: /^Read/ }).click();
  await expect(
    page.locator('article').filter({ hasText: 'Test Dua' }).first()
  ).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'SubhanAllah' })).toHaveCount(0);

  await typeTrigger.click();
  await page.getByRole('menuitemradio', { name: /^Audio/ }).click();
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'Test Dua' })).toHaveCount(0);

  await typeTrigger.click();
  await page.getByRole('menuitemradio', { name: /^All types/ }).click();
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();
});

test('language filter narrows the library server-side', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const languageTrigger = page.getByRole('button', { name: /^Filter by language:/ });
  await languageTrigger.click();
  await page.getByRole('menuitemradio', { name: 'Arabic' }).click();

  await expect(languageTrigger).toHaveAccessibleName(/Arabic/);
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'Test Dua' })).toHaveCount(0);

  await languageTrigger.click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();

  await expect(languageTrigger).toHaveAccessibleName(/English/);
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'SubhanAllah' })).toHaveCount(0);

  await languageTrigger.click();
  await page.getByRole('menuitemradio', { name: 'All languages' }).click();
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
});

test('favorites, featured and type filters combine and clear', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.removeItem('noor-dhikr-user'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  await page
    .locator('article')
    .filter({ hasText: 'Test Dua' })
    .first()
    .getByRole('button', { name: 'Add to favorites' })
    .click();

  const favoritesToggle = page.getByRole('button', { name: /^Favorites/ });
  await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'false');
  await favoritesToggle.click();
  await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'SubhanAllah' })).toHaveCount(0);

  const featuredToggle = page.getByRole('button', { name: /^Featured/ });
  await featuredToggle.click();
  await expect(featuredToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();

  // No favorite audio rows: the per-type empty state wins.
  const typeTrigger = page.getByRole('button', { name: /^Filter by type:/ });
  await typeTrigger.click();
  await page.getByRole('menuitemradio', { name: /^Audio/ }).click();
  await expect(page.getByText('No favorites yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(featuredToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(typeTrigger).toHaveAccessibleName(/All types/);
  await expect(page.getByRole('button', { name: 'Clear filters' })).toHaveCount(0);
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
});

test('seeded categories populate the Category filter and filter the library', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const categoryTrigger = page.getByRole('button', { name: /^Filter by category:/ });
  await expect(categoryTrigger).toBeVisible();
  await categoryTrigger.click();

  const categories = [
    'General',
    'Quran Studies',
    'Hadith',
    'Aqeedah',
    'Fiqh',
    'Tafsir',
    'Seerah',
    'Islamic History',
    'Dua & Dhikr',
    'Marriage & Family',
    'Children',
    'Spirituality',
    'Arabic Language',
  ];
  for (const name of categories) {
    await expect(
      page.getByRole('menuitemradio', { name: new RegExp(`^${name}`) })
    ).toBeVisible();
  }

  // The fixtures are not assigned to any category, so the seeded category is
  // selectable but empty until an admin adds content to it.
  await page.getByRole('menuitemradio', { name: /^Hadith/ }).click();
  await expect(categoryTrigger).toHaveAccessibleName(/Hadith/);
  await expect(page.getByText('No content in this collection yet.')).toBeVisible();

  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(categoryTrigger).toHaveAccessibleName(/All categories/);
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
});

test('an empty server result shows the filtered empty state and clears', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const featuredToggle = page.getByRole('button', { name: /^Featured/ });
  await featuredToggle.click();
  await expect(page.locator('article').filter({ hasText: 'Test Dua' }).first()).toBeVisible();
  await expect(page.locator('article').filter({ hasText: 'SubhanAllah' })).toHaveCount(0);

  // The E2E fixtures have no Azerbaijani rows; the filter stays active even
  // though its count drops to zero, so the empty state must explain why.
  const languageTrigger = page.getByRole('button', { name: /^Filter by language:/ });
  await languageTrigger.click();
  await page.getByRole('menuitemradio', { name: 'Azerbaijani' }).click();

  await expect(page.getByText('No content matches these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).first().click();
  await expect(languageTrigger).toHaveAccessibleName(/All languages/);
  await expect(
    page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
  ).toBeVisible();
});
