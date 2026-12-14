import { expect, test, type Page } from '@playwright/test';

/**
 * Keyboard accessibility: cards that navigate (surah list, search results,
 * juz index, memorization surahs, library books) are real buttons and the
 * reader header controls are separate buttons, so Enter/Space work without a
 * pointer.
 */

function makeSurah(number: number, name: string, texts: string[]) {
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

const ALHAMDULILLAH = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';

const SURAH_ONE = makeSurah(1, 'Al-Fatihah', [
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
  ALHAMDULILLAH,
  ...Array.from({ length: 18 }, (_, index) => `آيَةُ الْفَاتِحَةِ ${index + 3}`),
]);

function surahPayload() {
  return JSON.stringify({
    code: 200,
    status: 'OK',
    data: SURAH_ONE,
    translations: [{ id: 'en.sahih', data: SURAH_ONE }],
    translation: SURAH_ONE,
  });
}

async function mockSurahOne(page: Page) {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: surahPayload(),
    });
  });
}

async function openQuran(page: Page) {
  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
}

async function activateWithKeyboard(page: Page, locator: ReturnType<Page['locator']>, key: 'Enter' | 'Space') {
  await locator.focus();
  await expect(locator).toBeFocused();
  await page.keyboard.press(key);
}

test('surah cards and reader header controls work with the keyboard', async ({ page }) => {
  await mockSurahOne(page);
  await openQuran(page);

  // Surah list card: focus + Enter opens the reader.
  const surahCard = page.getByRole('button', { name: /Al-Fatihah.*الفاتحة/ }).first();
  await activateWithKeyboard(page, surahCard, 'Enter');
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  // Reader header: the surah-details button opens the info panel on Enter.
  const details = page.getByRole('button', { name: /Tap for details/ });
  await activateWithKeyboard(page, details, 'Enter');
  await expect(page.getByText('Theme Summary')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).first().click();
  await expect(page.getByText('Theme Summary')).toHaveCount(0);

  // "Mark all read" is its own button (not a clickable span).
  const markAllRead = page.getByRole('button', { name: /Mark all read/ });
  await activateWithKeyboard(page, markAllRead, 'Enter');
  await expect(page.getByText('All verses marked as read').first()).toBeVisible();
});

test('search result cards open the reader with Space', async ({ page }) => {
  await mockSurahOne(page);
  await page.route(/\/api\/quran\/search\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 200,
        status: 'OK',
        data: {
          count: 1,
          matches: [
            {
              number: 2,
              numberInSurah: 2,
              text: 'All praise is due to Allah, Lord of the worlds',
              surah: { number: 1, name: 'الفاتحة', englishName: 'Al-Fatihah' },
            },
          ],
        },
      }),
    });
  });

  await openQuran(page);
  await page.getByRole('button', { name: /Search the Holy Quran/ }).click();
  const searchInput = page.getByPlaceholder('Enter words to search...');
  await expect(searchInput).toBeVisible();
  await searchInput.fill('praise');

  const result = page.getByRole('button', { name: /All praise is due to Allah/ });
  await expect(result).toBeVisible({ timeout: 10_000 });
  await activateWithKeyboard(page, result, 'Space');
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });
});

test('juz and memorization cards are keyboard buttons', async ({ page }) => {
  await mockSurahOne(page);
  await openQuran(page);

  await page.getByRole('button', { name: /Browse 30 Juz of Quran/ }).click();
  await expect(page.getByText('Juz List', { exact: true }).first()).toBeVisible();
  const juzCard = page.getByRole('button', { name: /Al-Fatihah.*Al-Baqarah/ }).first();
  await expect(juzCard).toBeVisible();
  await activateWithKeyboard(page, juzCard, 'Enter');
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });

  await page.getByRole('button', { name: /Practice memorization/ }).click();
  await expect(page.getByRole('heading', { name: 'Memorization' })).toBeVisible();
  const memorizeCard = page.getByRole('button', { name: /Al-Fatihah/ }).first();
  await expect(memorizeCard).toBeVisible();
  await activateWithKeyboard(page, memorizeCard, 'Enter');
  await expect(page.getByText('Difficulty:')).toBeVisible({ timeout: 10_000 });
});

test('library book cards are keyboard buttons', async ({ page }) => {
  await page.goto('/en/ebooks', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });

  const bookCard = page.getByTestId('ebook-card').first();
  await expect(bookCard).toBeVisible({ timeout: 15_000 });
  // Every book card is a native button, not a clickable div.
  await expect(bookCard).toHaveAttribute('type', 'button');
  await activateWithKeyboard(page, bookCard, 'Enter');
  // Enter opens the book's details view.
  await expect(page.getByRole('heading', { name: 'Book Details' })).toBeVisible({
    timeout: 10_000,
  });
});
