import { expect, test } from '@playwright/test';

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
