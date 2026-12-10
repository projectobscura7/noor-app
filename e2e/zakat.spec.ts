import { expect, test } from '@playwright/test';

/**
 * Zakat calculator: deep link, live calculation, basis switching and
 * persistence. The view is client-rendered with localStorage only, so this
 * also proves the /zakat route and Settings entry point.
 */
test.describe('zakat calculator', () => {
  test('calculates, persists and follows the nisab basis', async ({ page }) => {
    await page.goto('/en/zakat');
    await expect(page.getByRole('heading', { name: 'Zakat Calculator' })).toBeVisible();

    // Silver basis (default): nisab = 595 × 1 = 595; 2.5% of 10,000 = 250.
    await page.locator('#zakat-price').fill('1');
    await page.locator('#zakat-bank').fill('10000');
    await expect(page.locator('#zakat-nisab')).toHaveText('$595.00');
    await expect(page.locator('#zakat-due')).toHaveText('$250.00');

    // Inputs survive a reload.
    await page.reload();
    await expect(page.locator('#zakat-bank')).toHaveValue('10000');
    await expect(page.locator('#zakat-due')).toHaveText('$250.00');

    // Gold basis: nisab = 85 × 80 = 6,800; 5,000 net wealth is below it.
    await page.getByRole('button', { name: /^Gold/ }).click();
    await page.locator('#zakat-price').fill('80');
    await page.locator('#zakat-bank').fill('5000');
    await expect(page.locator('#zakat-nisab')).toHaveText('$6,800.00');
    await expect(page.locator('#zakat-below')).toBeVisible();

    // Back to silver: 5,000 is above 595, so 2.5% = 125 is due.
    await page.getByRole('button', { name: /^Silver/ }).click();
    await expect(page.locator('#zakat-due')).toHaveText('$125.00');
  });

  test('opens from Settings', async ({ page }) => {
    await page.goto('/en/prayer-times');
    await page.getByRole('button', { name: 'Settings' }).first().click();

    await page.getByRole('button', { name: /Zakat Calculator/ }).click();
    await expect(page).toHaveURL(/\/en\/zakat$/);
    await expect(page.getByRole('heading', { name: 'Zakat Calculator' })).toBeVisible();
  });
});
