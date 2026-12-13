import { expect, test } from '@playwright/test';

/**
 * Memorization progress persists per surah in localStorage. The surah payload
 * is mocked so the check does not depend on the upstream Quran API.
 */
const AYAHS = Array.from({ length: 7 }, (_, index) => ({
  numberInSurah: index + 1,
  text: `آية رقم ${index + 1} من سورة الفاتحة`,
}));

test('memorization progress survives leaving the screen and reloading', async ({ page }) => {
  await page.route('**/api/quran/surah/1**', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        code: 200,
        status: 'OK',
        data: { number: 1, ayahs: AYAHS },
        translation: {
          number: 1,
          ayahs: AYAHS.map((ayah) => ({
            numberInSurah: ayah.numberInSurah,
            text: `Verse ${ayah.numberInSurah}`,
          })),
        },
      }),
    });
  });

  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Memorize/ }).first().click();
  await page.getByText('Al-Fatihah').first().click();

  await expect(page.getByText('0 / 7 memorized')).toBeVisible();
  await page.getByRole('button', { name: 'Reveal All' }).click();
  await expect(page.getByText('1 / 7 memorized')).toBeVisible();

  // Reload and reopen the same surah: the completed ayah is still recorded.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  const memorize = page.getByRole('button', { name: /Memorize/ });
  if ((await memorize.count()) > 0) await memorize.first().click();
  await page.getByText('Al-Fatihah').first().click();

  await expect(page.getByText('1 / 7 memorized')).toBeVisible();

  // The selection screen reflects the saved progress on the surah card. Scope
  // the Back button to the practice header — the Quran shell has its own
  // icon-only Back with the same accessible name.
  await page
    .locator('header', { hasText: 'Difficulty' })
    .getByRole('button', { name: 'Back' })
    .click();
  await expect(page.getByText('1/7').first()).toBeVisible();
  await page.getByText('Al-Fatihah').first().click();
  await expect(page.getByText('1 / 7 memorized')).toBeVisible();

  // Clearing progress persists too.
  await page.getByRole('button', { name: 'Clear progress' }).click();
  await expect(page.getByText('0 / 7 memorized')).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  if ((await page.getByRole('button', { name: /Memorize/ }).count()) > 0) {
    await page.getByRole('button', { name: /Memorize/ }).first().click();
  }
  await page.getByText('Al-Fatihah').first().click();

  await expect(page.getByText('0 / 7 memorized')).toBeVisible();
});

test('statistics summarises memorization progress', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'noor-memorization-v1',
      JSON.stringify({
        version: 1,
        surahs: { '1': { completed: [1, 2, 3], updatedAt: new Date().toISOString() } },
      })
    );
  });

  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Statistics/ }).first().click();

  await expect(page.getByText('Surahs practiced')).toBeVisible();
  await expect(page.getByText('3 Ayah')).toBeVisible();
});
