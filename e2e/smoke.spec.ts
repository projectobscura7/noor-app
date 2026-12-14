import { expect, test } from '@playwright/test';

/**
 * Public-route smoke tests (OPS-02).
 *
 * These guard the four highest-traffic entry points against build, routing and
 * rendering regressions. Deeper flows (auth, bookmark sync) stay in unit/API
 * tests until an authenticated E2E fixture exists.
 */
const routes = [
  { path: '/en', title: /Noor/, name: 'English landing page' },
  { path: '/en/quran', title: /Quran/i, name: 'Quran' },
  { path: '/en/prayer-times', title: /Prayer Times/i, name: 'Prayer times' },
  { path: '/en/dhikr', title: /Dhikr/i, name: 'Dhikr library' },
  { path: '/en/login', title: /Login/i, name: 'Login' },
  { path: '/en/terms', title: /Terms of Service/i, name: 'Terms of service' },
  { path: '/en/privacy', title: /Privacy Policy/i, name: 'Privacy policy' },
] as const;

for (const route of routes) {
  test(`${route.name} responds 200 with its document title`, async ({ page }) => {
    const response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(route.title);
  });
}

test('login page renders the credential form', async ({ page }) => {
  await page.goto('/en/login');

  await expect(page.locator('#email')).toBeVisible();
  await expect(page.locator('#password')).toBeVisible();
});

test('landing page lists the zakat and reading-plan features', async ({ page }) => {
  await page.goto('/en');

  await expect(page.getByRole('heading', { name: 'Zakat Calculator' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Reading Plans' })).toBeVisible();
});

test('Russian landing copy is translated', async ({ page }) => {
  // Regression: the hero, features and CTA blocks once shipped English copy
  // on the Russian site. The hero title is a styled paragraph and the CTA
  // heading includes its subtitle, so match those by text/partial name.
  await page.goto('/ru');

  await expect(page.getByText('Ваш исламский спутник').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Калькулятор закята' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Готовы начать/ })).toBeVisible();
});

test('bottom navigation opens the selected section', async ({ page }) => {
  // Regression: the URL→view effect used to depend on currentView, so every
  // in-app nav click was reverted to the view implied by the old URL.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });
  // The nav markup is server-rendered; wait for the shell effect so the click
  // cannot land in the pre-hydration window (heavier view chunks widen it).
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const bottomNav = page.locator('nav').last();
  await bottomNav.getByRole('button', { name: 'Library' }).click();
  await expect(page).toHaveURL(/\/en\/ebooks$/);
  await expect(page.getByText('Islamic Library').first()).toBeVisible();

  await bottomNav.getByRole('button', { name: 'Qibla' }).click();
  await expect(page).toHaveURL(/\/en\/qibla$/);
  await expect(page.getByText('Qibla Direction')).toBeVisible();

  // Settings keeps its Dhikr shortcut, and Dhikr is also a first-class tab.
  await bottomNav.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('main').getByRole('button', { name: /^Dhikr/ })).toBeVisible();
  await bottomNav.getByRole('button', { name: 'Dhikr', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/dhikr$/);
  await expect(page.getByRole('group', { name: 'Filters' })).toBeVisible();
  await expect(page.getByText('SubhanAllah').first()).toBeVisible();

  await page.getByRole('button', { name: 'Listen', exact: true }).first().click();
  await expect(page.locator('[data-playing]')).not.toHaveAttribute('data-playing', 'none');
  await expect
    .poll(() => page.locator('audio').evaluate((element) => (element as HTMLAudioElement).src))
    .toContain('/audio/dhikr/');

  // The media-type filter replaces the old Audio/Video/Read tabs.
  const typeFilter = page.getByRole('button', { name: /^Filter by type:/ });
  await typeFilter.click();
  await page.getByRole('menuitemradio', { name: /^Video/ }).click();
  await expect(page.getByText('No video content yet.')).toBeVisible();
  await typeFilter.click();
  await page.getByRole('menuitemradio', { name: /^Read/ }).click();
  await expect(page.getByText('Test Dua').first()).toBeVisible();
  await typeFilter.click();
  await page.getByRole('menuitemradio', { name: /^All types/ }).click();

  await page.getByPlaceholder('Search audio, video and reading').fill('SubhanAllah');
  await expect(page.getByText('Search results')).toBeVisible();
});

test('restores the persisted in-app locale without a hydration mismatch', async ({ page }) => {
  const hydrationErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // Dev builds name the mismatch; production builds report #418/#423.
    if (/hydrat|did not match|#418|#423/i.test(text)) hydrationErrors.push(text);
  });

  await page.addInitScript(() => {
    localStorage.setItem(
      'noor-i18n-locale',
      JSON.stringify({ state: { locale: 'tr' }, version: 0 })
    );
  });

  await page.goto('/en/prayer-times', { waitUntil: 'domcontentloaded' });

  // The persisted locale applies after mount: the shell nav and the app
  // screens are Turkish, not the English SSR fallback (UX-01/UX-05).
  await expect(page.getByText('Takvim', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Bugünkü Namaz Vakitleri', { exact: true }).first()).toBeVisible();

  await page.goto('/en/dhikr');
  await expect(page.getByRole('group', { name: 'Filtreler' })).toBeVisible();
  await expect(
    page.getByPlaceholder('Ses, video ve okuma içeriğinde ara')
  ).toBeVisible();

  await page.goto('/en/qibla');
  await expect(page.getByText('Kıble Yönü', { exact: true }).first()).toBeVisible();

  await page.goto('/en/calendar');
  await expect(page.getByText('İkindi', { exact: true }).first()).toBeVisible();

  expect(hydrationErrors).toEqual([]);
});
