import { expect, test } from '@playwright/test';

/**
 * RTL regression guards for the Arabic website surface.
 *
 * These do not replace a visual pass; they pin the structural properties that
 * broke before (direction, horizontal overflow, mirrored icons and bidi time
 * strings) so a future change cannot silently regress them.
 */
const RTL_ROUTES = ['/ar', '/ar/login', '/ar/terms', '/ar/prayer-times', '/ar/quran'];

for (const path of RTL_ROUTES) {
  test(`${path} is RTL without horizontal overflow`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await page.waitForTimeout(600);

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth + 1);
  });
}

test('login inputs put the leading icon on the right and the reveal toggle on the left', async ({ page }) => {
  await page.goto('/ar/login');
  await expect(page.locator('#email')).toBeVisible();

  const boxes = await page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, center: r.left + r.width / 2 };
    };
    const email = document.querySelector('#email')!;
    const emailIcon = email.parentElement!.querySelector('svg')!;
    const password = document.querySelector('#password')!;
    const reveal = password.parentElement!.querySelector('button')!;
    return {
      email: box(email),
      emailIcon: box(emailIcon),
      password: box(password),
      reveal: box(reveal),
    };
  });

  // Start side in RTL is the right edge.
  expect(boxes.emailIcon.center).toBeGreaterThan(boxes.email.center);
  expect(boxes.reveal.center).toBeLessThan(boxes.password.center);
});

test('legal back arrow is mirrored', async ({ page }) => {
  await page.goto('/ar/terms');
  const scale = await page.evaluate(() => {
    const arrow = [...document.querySelectorAll('span')].find((el) => el.textContent?.trim() === '←');
    return arrow ? getComputedStyle(arrow).scale : null;
  });
  expect(scale).toContain('-1');
});

test('Quran shell mirrors navigation, search and back controls', async ({ page }) => {
  await page.goto('/ar/quran');
  await expect(page.getByText('The Noble Quran').first()).toBeVisible({ timeout: 30_000 });

  const data = await page.evaluate(() => {
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, center: r.left + r.width / 2 };
    };
    const search = document.querySelector('input[placeholder*="Search surahs"]') as HTMLInputElement;
    const icon = search.parentElement!.querySelector('svg')!;
    const navLabel = [...document.querySelectorAll('button p')].find((p) => p.textContent?.trim() === 'Surahs')!;
    const back = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Back')!;
    return {
      search: box(search),
      icon: box(icon),
      navAlign: getComputedStyle(navLabel).textAlign,
      back: box(back),
      innerWidth: window.innerWidth,
    };
  });

  expect(data.icon.center).toBeGreaterThan(data.search.center);
  expect(['start', 'right']).toContain(data.navAlign);
  expect(data.back.left).toBeGreaterThan(data.innerWidth / 2);
});

test('prayer times keep Latin time strings in logical order', async ({ page }) => {
  await page.goto('/ar/prayer-times');
  // Wait for the home screen (the header clock renders before the upstream
  // prayer times arrive; the assertion should not depend on the network).
  await expect(page.locator('bdi[dir="ltr"]').first()).toBeVisible({ timeout: 20_000 });

  const times = await page.evaluate(() =>
    [...document.querySelectorAll('bdi[dir="ltr"]')]
      .map((el) => el.textContent?.trim() ?? '')
      .filter((text) => /\b(?:AM|PM)\b/.test(text))
  );
  expect(times.length).toBeGreaterThan(0);
  for (const time of times) {
    expect(time).toMatch(/^\d{1,2}:\d{2}\s?(?:AM|PM)$/);
  }
});
