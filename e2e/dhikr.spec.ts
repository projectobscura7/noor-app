import { expect, test } from '@playwright/test';

/**
 * Local-first Dhikr interactions: favorites persist in the device store and
 * the player exposes seek/speed/repeat controls. No signed-in session needed.
 */
test('favorites persist locally and the player exposes its controls', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.removeItem('noor-dhikr-user'));
  await page.reload({ waitUntil: 'domcontentloaded' });

  await expect(page.getByRole('group', { name: 'Filters' })).toBeVisible();
  const card = page.locator('article').filter({ hasText: 'SubhanAllah' }).first();
  await card.getByRole('button', { name: 'Add to favorites' }).click();
  await expect(
    card.getByRole('button', { name: 'Remove from favorites' })
  ).toBeVisible();

  const favoritesToggle = page.getByRole('button', { name: /^Favorites/ });
  await favoritesToggle.click();
  await expect(favoritesToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'Listen', exact: true }).click();
  await expect(page.locator('[data-playing]')).not.toHaveAttribute(
    'data-playing',
    'none'
  );
  await expect(page.getByRole('slider', { name: 'Seek' })).toBeVisible();

  const speed = page.getByRole('combobox', { name: 'Playback speed' });
  await speed.click();
  await page.getByRole('option', { name: '1.25×' }).click();
  await expect
    .poll(() =>
      page.locator('audio').evaluate((element) => (element as HTMLAudioElement).playbackRate)
    )
    .toBe(1.25);

  await page.getByRole('button', { name: 'Repeat' }).click();
  await page.getByRole('menuitemradio', { name: 'Repeat one' }).click();
  await expect(page.getByRole('button', { name: 'Repeat' })).toContainText('Repeat one');

  const metadata = await page.evaluate(
    () => navigator.mediaSession?.metadata?.title ?? null
  );
  if (metadata !== null) expect(metadata).toBeTruthy();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(
    page
      .locator('article')
      .filter({ hasText: 'SubhanAllah' })
      .first()
      .getByRole('button', { name: 'Remove from favorites' })
  ).toBeVisible();
});
