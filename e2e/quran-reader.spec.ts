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

const SURAH_THREE = makeSurah(
  3,
  'Aal-Imran',
  Array.from({ length: 60 }, (_, index) => `آيَةُ آلِ عِمْرَانَ ${index + 1}`)
);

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

test('clears stale playback when switching surah and leaving the reader', async ({ page }) => {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });
  await page.route(/\/api\/quran\/surah\/2\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_TWO),
    });
  });
  await page.route(/\/api\/quran\/audio\//, async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await openReader(page);
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  // Starting an ayah renders the mini player; a failed audio fetch still
  // leaves the player visible (that is what the surah-change reset targets).
  await page.getByRole('button', { name: 'Play', exact: true }).first().click();
  await expect(page.locator('[data-audio-player]')).toBeVisible();

  await page.getByRole('button', { name: 'Next surah' }).click();
  await expect(page.locator('[data-audio-player]')).toHaveCount(0);

  await expect(page.getByText('الم').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-audio-player]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(0);

  // Leaving the reader unmounts the player; coming back must not resurrect
  // the previous ayah's controls.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.waitForURL(/\/en(\/prayer-times)?\/?$/);
  await page
    .getByRole('navigation')
    .first()
    .getByRole('button', { name: 'Quran', exact: true })
    .click();
  await page.waitForURL(/\/en\/quran/);
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /Read the Quran/ }).click();

  await expect(page.getByText('الم').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('[data-audio-player]')).toHaveCount(0);
});

test('jumps to a bookmarked ayah once gated content arrives', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'quran-app-storage',
      JSON.stringify({
        state: {
          bookmarks: [{
            id: 'bm-3-30',
            surahNumber: 3,
            ayahNumber: 30,
            createdAt: '2026-01-01T00:00:00.000Z',
          }],
        },
        version: 2,
      })
    );
  });

  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });
  const gate = createGate();
  await page.route(/\/api\/quran\/surah\/3\?/, async (route) => {
    await gate.promise;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_THREE),
    });
  });

  await openReader(page);
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: /^Bookmarks/ }).click();
  await page.getByRole('button', { name: /Aal-Imran : 30/ }).click();

  // The target must not be scrolled to from a fixed timeout while the surah
  // is still loading.
  await expect(page.getByRole('status', { name: 'Loading surah…' })).toBeVisible();
  await expect(page.locator('#ayah-30')).toHaveCount(0);

  gate.release();
  await expect(page.locator('#ayah-30')).toBeVisible({ timeout: 10_000 });

  await expect
    .poll(async () =>
      page.locator('#ayah-30').evaluate((element) => {
        const container = element.closest('[data-reader-scroll]');
        if (!container) return false;
        const rect = element.getBoundingClientRect();
        const viewport = container.getBoundingClientRect();
        return rect.top < viewport.bottom && rect.bottom > viewport.top;
      })
    )
    .toBe(true);
});

test('renders word-by-word translations and discloses an English fallback', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'quran-app-storage',
      JSON.stringify({
        state: {
          // v2 persisted settings with the legacy Urdu edition id; hydration
          // must migrate it to the quran.com `ur` language code.
          settings: {
            arabicFontSize: 28,
            translationFontSize: 16,
            selectedTranslations: ['en.sahih'],
            activeTranslations: ['en.sahih'],
            selectedReciter: 'ar.alafasy',
            showTranslations: true,
            showWordByWord: true,
            selectedWordByWordLang: 'ur.jalandhry',
            autoScroll: false,
            readingMode: 'both',
            dailyGoal: 10,
            showTajweed: false,
            repeatMode: 'off',
            repeatCount: 3,
            audioRepeatMode: 'none',
            audioVolume: 80,
            playbackSpeed: 1,
            audioDelay: 0,
            audioRepeatCount: 3,
          },
        },
        version: 2,
      })
    );
  });

  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });
  let requestedLanguage: string | null = null;
  await page.route(/\/api\/quran\/wordbyword\/1\?/, async (route) => {
    requestedLanguage = new URL(route.request().url()).searchParams.get('lang');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        surahNumber: 1,
        language: 'ur',
        fallbackToEnglish: true,
        ayahs: [
          {
            // Surah 1 renders ayah 1 as the standalone bismillah block, so the
            // word-by-word card under test is ayah 2.
            numberInSurah: 2,
            words: [
              {
                position: 1,
                arabic: 'بِسْمِ',
                translation: 'شروع',
                transliteration: 'Bismi',
              },
              {
                position: 2,
                arabic: 'اللَّهِ',
                translation: 'اللہ کے نام سے',
                transliteration: 'Allahi',
              },
            ],
          },
        ],
      }),
    });
  });

  await openReader(page);
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  await expect(page.getByText('Bismi')).toBeVisible();
  await expect(page.getByText('Allahi')).toBeVisible();
  await expect(page.getByText('شروع')).toBeVisible();
  await expect(
    page.getByText('This language has no word-by-word translation; showing English.')
  ).toBeVisible();
  expect(requestedLanguage).toBe('ur');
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


test('renders reader controls and audio player in the persisted locale', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'noor-i18n-locale',
      JSON.stringify({ state: { locale: 'ru' }, version: 0 })
    );
  });
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(SURAH_ONE),
    });
  });
  await page.route(/\/api\/quran\/audio\//, async (route) => {
    await route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });

  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /Читать Коран/ }).click();
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  // Ayah action buttons carry localized accessible names.
  await expect(page.getByRole('button', { name: 'Тафсир' }).first()).toBeVisible();

  // The floating settings panel and its section headers are localized too.
  await page.getByRole('button', { name: 'Открыть настройки' }).click();
  await expect(page.getByText('Отображение', { exact: true })).toBeVisible();
  await expect(page.getByText('Действия', { exact: true })).toBeVisible();
  await expect(page.getByText('Быстрые настройки страницы')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByText('Отображение', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Воспроизвести', exact: true }).first().click();
  const player = page.locator('[data-audio-player]');
  await expect(player).toBeVisible();
  await expect(player.getByText('Аудиофайл не найден').first()).toBeVisible();
  await expect(
    player.getByRole('button', { name: 'Параметры воспроизведения' })
  ).toBeVisible();

  // Expanding the player surfaces localized range, repeat and offline sections.
  await player.getByRole('button', { name: 'Параметры воспроизведения' }).click();
  await expect(page.getByRole('button', { name: 'Остановить' })).toBeVisible();
  await expect(page.getByText('Диапазон', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Офлайн-аудио', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Скачать эту суру' })).toBeVisible();
});
