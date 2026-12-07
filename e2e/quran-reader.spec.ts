import { expect, test, type Page } from '@playwright/test';

/**
 * Quran reader loading states. Every surah request is intercepted so the test
 * controls exactly when content resolves and never depends on the upstream CDN.
 */

function makeSurah(
  number: number,
  name: string,
  texts: string[]
) {
  return {
    number,
    name,
    englishName: name,
    englishNameTranslation: name,
    numberOfAyahs: texts.length,
    revelationType: 'Meccan',
    ayahs: texts.map((text, index) => ({
      number: index + 1,
      text,
      numberInSurah: index + 1,
      juz: 1,
      manzil: 1,
      page: 1,
      ruku: 1,
      hizbQuarter: 1,
      sajda: false,
    })),
  };
}

const SURAH_ONE = makeSurah(1, 'Al-Fatihah', [
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
  ...Array.from({ length: 18 }, (_, index) => `آيَةُ الْفَاتِحَةِ ${index + 3}`),
]);

const SURAH_TWO = makeSurah(2, 'Al-Baqarah', ['الم', 'ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ']);

const ALHAMDULILLAH = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';

function payload(surah: ReturnType<typeof makeSurah>) {
  return JSON.stringify({
    code: 200,
    status: 'OK',
    data: surah,
    translations: [{ id: 'en.sahih', data: surah }],
    translation: surah,
  });
}

function createGate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { promise, release };
}

async function openReader(page: Page) {
  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /Read the Quran/ }).click();
}

test('shows one calm, neutral loading state before content renders', async ({ page }) => {
  const gate = createGate();
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await gate.promise;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });

  await openReader(page);

  const loader = page.getByRole('status', { name: 'Loading surah…' });
  await expect(loader).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(12);
  await expect(page.locator('[data-slot="skeleton"].bg-accent')).toHaveCount(0);
  await expect(page.locator('[data-slot="skeleton"]').first()).toHaveClass(
    /bg-muted-foreground/
  );

  gate.release();
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });
  await expect(loader).toHaveCount(0);
});

test('switches surahs with a neutral skeleton, one bismillah and a scroll reset', async ({
  page,
}) => {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });
  const gate = createGate();
  await page.route(/\/api\/quran\/surah\/2\?/, async (route) => {
    await gate.promise;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_TWO),
    });
  });

  await openReader(page);
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  const scroller = page.locator('[data-reader-scroll]');
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight - 120;
  });

  await page.getByRole('button', { name: 'Next surah' }).click();

  await expect(page.getByText('Al-Baqarah').first()).toBeVisible();
  await expect(page.locator('.bismillah-frame')).toHaveCount(1);
  await expect(page.getByRole('status', { name: 'Loading surah…' })).toBeVisible();
  await expect(page.locator('[data-slot="skeleton"]')).toHaveCount(12);
  await expect(page.locator('[data-slot="skeleton"].bg-accent')).toHaveCount(0);
  await expect
    .poll(() => scroller.evaluate((element) => element.scrollTop))
    .toBe(0);

  gate.release();
  await expect(page.getByText('الم').first()).toBeVisible({ timeout: 10_000 });
});

test('keeps the loaded surah cached after leaving and re-entering the Quran app', async ({
  page,
}) => {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });

  await openReader(page);
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.waitForURL(/\/en(\/prayer-times)?\/?$/);
  await page
    .getByRole('navigation')
    .first()
    .getByRole('button', { name: 'Quran', exact: true })
    .click();
  await page.waitForURL(/\/en\/quran/);
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  // Any new request is held; the singleton QueryClient should serve the
  // previous surah from memory and never show the loading state.
  const gate = createGate();
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await gate.promise;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });

  await page.getByRole('button', { name: /Read the Quran/ }).click();
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('status', { name: 'Loading surah…' })).toHaveCount(0);

  gate.release();
});
