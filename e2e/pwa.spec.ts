import { expect, test, type Locator } from '@playwright/test';

/**
 * Installed-PWA regression guards.
 *
 * The manifest is what locks orientation and chooses the desktop window frame;
 * Playwright cannot install a PWA, so these assert the served metadata and the
 * shell's portrait-to-landscape reflow.
 */
test('the manifest keeps apps rotatable and the desktop window native', async ({ page, request }) => {
  await page.goto('/en', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('link[rel="manifest"]').first()).toHaveAttribute(
    'href',
    '/manifest.json'
  );
  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).toContain('viewport-fit=cover');

  const response = await request.get('/manifest.json', {
    headers: { 'Accept-Language': 'en-US,en;q=0.9' },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toContain('no-cache');
  expect(response.headers()['vary']).toContain('Accept-Language');

  const manifest = (await response.json()) as Record<string, unknown>;
  expect(manifest.display).toBe('standalone');
  expect(manifest.orientation).toBeUndefined();
  expect(manifest.display_override).toBeUndefined();
  expect(manifest.start_url).toBe('/en/prayer-times?utm_source=pwa');
});

test('the manifest stays localized without a portrait lock', async ({ request }) => {
  const response = await request.get('/manifest.json', {
    headers: { 'Accept-Language': 'ar-AE,ar;q=0.9' },
  });
  expect(response.status()).toBe(200);

  const manifest = (await response.json()) as Record<string, unknown>;
  expect(manifest.lang).toBe('ar');
  expect(manifest.dir).toBe('rtl');
  expect(manifest.start_url).toBe('/ar/prayer-times?utm_source=pwa');
  expect(manifest.orientation).toBeUndefined();
  expect(manifest.display_override).toBeUndefined();
});

test('the app shell reflows from portrait to phone landscape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  await page.setViewportSize({ width: 844, height: 390 });
  await expect
    .poll(() => page.evaluate(() => matchMedia('(orientation: landscape)').matches))
    .toBe(true);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  const bottomNav = page.locator('nav').last();
  await expect(bottomNav).toBeVisible();
  const box = await bottomNav.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error('Bottom navigation is not rendered');
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(391);
});

test('the bottom navigations compact in phone landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const noorNav = page.locator('.noor-bottom-nav');
  await expect(noorNav).toBeVisible();
  const noorBox = await noorNav.boundingBox();
  expect(noorBox).not.toBeNull();
  if (!noorBox) throw new Error('Noor bottom navigation is not rendered');
  expect(noorBox.height).toBeLessThan(50);
  await expect(noorNav.getByRole('button', { name: 'Settings' })).toBeVisible();

  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  const quranNav = page.locator('.quran-bottom-nav');
  await expect(quranNav).toBeVisible();
  const quranBox = await quranNav.boundingBox();
  expect(quranBox).not.toBeNull();
  if (!quranBox) throw new Error('Quran bottom navigation is not rendered');
  expect(quranBox.height).toBeLessThan(50);
  await expect(quranNav.getByRole('button', { name: 'More' })).toBeVisible();
});

test('the install prompt follows the active locale', async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { __noorInstallPrompt: unknown }).__noorInstallPrompt = {
      prompt: () => Promise.resolve(),
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    };
  });

  await page.goto('/ru', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Установить Noor', { exact: true }).first()).toBeVisible({
    timeout: 8_000,
  });

  await page.evaluate(() => {
    window.dispatchEvent(new Event('noor:show-install-instructions'));
  });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Установить Noor', { exact: true })).toBeVisible();
  await expect(dialog.getByText(/Браузер может установить Noor как приложение/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Понятно' })).toBeVisible();
});

test('compact mobile controls meet 44px touch targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });

  const assertTouchTarget = async (button: Locator) => {
    await expect(button).toBeVisible();
    const box = await button.boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('Touch target is not rendered');
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
  };

  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await assertTouchTarget(page.getByRole('button', { name: 'Refresh', exact: true }).first());

  await page.goto('/en/calendar', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await assertTouchTarget(page.getByRole('button', { name: 'Previous', exact: true }).first());

  await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await assertTouchTarget(page.getByRole('button', { name: /^Filter by language:/ }));
  await assertTouchTarget(page.getByRole('button', { name: /^Filter by type:/ }));
  await assertTouchTarget(page.getByRole('button', { name: 'Add to favorites' }).first());
  // The filter row scrolls internally instead of widening the document.
  const filterOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(filterOverflow).toBeLessThanOrEqual(0);
});

test('the Qibla compass sits beside its readouts in phone landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/en/qibla', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const compass = page.locator('[data-qibla-compass]');
  const details = page.locator('[data-qibla-details]');
  await expect(compass).toBeVisible();
  await expect(details).toBeVisible();

  const compassBox = await compass.boundingBox();
  const detailsBox = await details.boundingBox();
  expect(compassBox).not.toBeNull();
  expect(detailsBox).not.toBeNull();
  if (!compassBox || !detailsBox) throw new Error('Qibla layout is not rendered');

  expect(compassBox.width).toBeLessThanOrEqual(240);
  expect(compassBox.x + compassBox.width).toBeLessThanOrEqual(detailsBox.x + 1);
  expect(compassBox.y + compassBox.height).toBeLessThanOrEqual(391);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
});

test('the Quran download center keeps a scrollable pane in landscape', async ({ page }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  await page.getByRole('button', { name: 'Download Center' }).click();
  await expect(page.getByRole('heading', { name: 'Download Center' })).toBeVisible();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);

  const panel = page.locator('[data-download-center]');
  await expect(panel).toBeVisible();
  const box = await panel.boundingBox();
  expect(box).not.toBeNull();
  if (!box) throw new Error('Download center is not rendered');
  expect(box.height).toBeGreaterThan(100);
  expect(box.y + box.height).toBeLessThanOrEqual(391);

  const scroll = await panel.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      overflowY: style.overflowY,
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    };
  });
  expect(scroll.overflowY).toBe('auto');
  expect(scroll.scrollHeight).toBeGreaterThan(scroll.clientHeight);
});
