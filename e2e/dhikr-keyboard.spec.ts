import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Keyboard/focus gate for the Dhikr screen. The route-level axe test covers the
 * static page; this test exercises the player, menus and popovers with the
 * keyboard and re-runs axe once the player is open.
 */
test('Dhikr filters and player are keyboard operable', async ({ page }) => {
  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await expect(page.getByRole('group', { name: 'Filters' })).toBeVisible();

  const languageTrigger = page.getByRole('button', { name: /^Filter by language:/ });
  await languageTrigger.focus();
  await page.keyboard.press('Enter');
  const allLanguages = page.getByRole('menuitemradio', { name: 'All languages' });
  const arabic = page.getByRole('menuitemradio', { name: 'Arabic' });
  await expect(allLanguages).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(arabic).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(languageTrigger).toBeFocused();
  await expect(languageTrigger).toHaveAccessibleName(/Arabic/);
  console.log('PASS language menu is keyboard operable and restores focus');

  await page.keyboard.press('Enter');
  await expect(allLanguages).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(languageTrigger).toHaveAccessibleName(/All languages/);

  const typeTrigger = page.getByRole('button', { name: /^Filter by type:/ });
  await typeTrigger.focus();
  await page.keyboard.press('Enter');
  const allTypes = page.getByRole('menuitemradio', { name: /^All types/ });
  const audioOption = page.getByRole('menuitemradio', { name: /^Audio/ });
  await expect(allTypes).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(audioOption).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(typeTrigger).toBeFocused();
  console.log('PASS type menu closes with Escape and restores focus');

  const card = page.locator('article').filter({ hasText: 'SubhanAllah' }).first();
  const addFavorite = card.getByRole('button', { name: 'Add to favorites' });
  await addFavorite.focus();
  await page.keyboard.press('Space');
  const removeFavorite = card.getByRole('button', { name: 'Remove from favorites' });
  await expect(removeFavorite).toBeVisible();
  await expect(removeFavorite).toHaveAttribute('aria-pressed', 'true');
  console.log('PASS favorite heart is keyboard operable');

  const listen = card.getByRole('button', { name: 'Listen', exact: true });
  await listen.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-playing]')).not.toHaveAttribute(
    'data-playing',
    'none'
  );

  const slider = page.getByRole('slider', { name: 'Seek' });
  await slider.waitFor({ state: 'visible' });
  // Wait for media metadata; seeking is ignored until the duration is known.
  await expect
    .poll(async () => Number(await slider.getAttribute('aria-valuemax')))
    .toBeGreaterThan(5);
  await slider.focus();
  const before = await page
    .locator('audio')
    .evaluate((element) => (element as HTMLAudioElement).currentTime);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(500);
  const after = await page
    .locator('audio')
    .evaluate((element) => (element as HTMLAudioElement).currentTime);
  expect(after).toBeGreaterThan(before + 1);
  console.log('PASS seek slider responds to arrow keys');

  const repeat = page.getByRole('button', { name: 'Repeat', exact: true });
  await repeat.focus();
  await page.keyboard.press('Enter');
  const repeatOff = page.getByRole('menuitemradio', { name: 'Repeat off' });
  const repeatOne = page.getByRole('menuitemradio', { name: 'Repeat one' });
  await expect(repeatOff).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(repeatOne).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(repeat).toContainText('Repeat one');
  console.log('PASS repeat menu is keyboard operable');

  const sleepTimer = page.getByRole('button', { name: 'Sleep timer', exact: true });
  await sleepTimer.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '5 min', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sleepTimer).toBeFocused();
  console.log('PASS sleep timer popover closes with Escape and restores focus');

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length,
      targets: violation.nodes
        .slice(0, 3)
        .map((node) => `${node.target.join(' ')} :: ${node.html.slice(0, 120)}`),
    }));
  expect(blocking).toEqual([]);
  console.log('PASS axe finds no critical/serious issues with the player open');
});
