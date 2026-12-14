import { expect, test, type Page } from '@playwright/test';

/**
 * Quran search: normalized surah matching (romanization, Arabic letter forms,
 * typos) and normalized result highlighting. The verse API is mocked so the
 * test never depends on upstream search availability.
 */

async function openSearch(page: Page) {
  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /Search the Holy Quran/ }).click();
  await expect(page.getByPlaceholder('Enter words to search...')).toBeVisible();
}

test('finds surahs by romanization, Arabic forms and small typos', async ({ page }) => {
  await page.route(/\/api\/quran\/search\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ code: 200, status: 'OK', data: { count: 0, matches: [] } }),
    });
  });

  await openSearch(page);
  const input = page.getByPlaceholder('Enter words to search...');

  // "yaseen" folds to the same compact form as "Ya-Sin".
  await input.fill('yaseen');
  await expect(page.getByText('Ya-Sin', { exact: true }).first()).toBeVisible({
    timeout: 10_000,
  });

  // Arabic without harakat, with ه instead of ة, still matches Al-Fatihah.
  await input.fill('الفاتحه');
  await expect(page.getByText('Al-Fatihah', { exact: true }).first()).toBeVisible();

  // A missing trailing letter is tolerated for Latin names.
  await input.fill('fatiha');
  await expect(page.getByText('Al-Fatihah', { exact: true }).first()).toBeVisible();
});

test('highlights normalized matches and shows surah suggestions beside results', async ({
  page,
}) => {
  await page.route(/\/api\/quran\/search\?/, async (route) => {
    const url = new URL(route.request().url());
    const q = url.searchParams.get('q') ?? '';
    const lang = url.searchParams.get('lang');
    let matches: unknown[] = [];

    if (lang === 'ar' && q.includes('الرحمن')) {
      matches = [
        {
          number: 1,
          numberInSurah: 1,
          text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ',
          surah: { number: 1, name: 'الفاتحة', englishName: 'Al-Fatihah' },
        },
      ];
    } else if (lang === 'en' && q.toLowerCase().includes('fatiha')) {
      matches = [
        {
          number: 1,
          numberInSurah: 1,
          text: 'Al-Fatihah is the opening chapter',
          surah: { number: 1, name: 'الفاتحة', englishName: 'Al-Fatihah' },
        },
      ];
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 200,
        status: 'OK',
        data: { count: matches.length, matches },
      }),
    });
  });

  await openSearch(page);
  const input = page.getByRole('textbox').first();

  // English query: the verse is highlighted and the matching surah is offered
  // as a shortcut above the verse results.
  await input.fill('fatiha');
  await expect(
    page.getByRole('button', { name: /Al-Fatihah/ }).first()
  ).toBeVisible({ timeout: 10_000 });
  await expect(page.locator('mark').filter({ hasText: 'Fatiha' }).first()).toBeVisible();

  // Arabic query without harakat highlights the diacritized Quran text.
  await page.getByRole('button', { name: 'العربية' }).click();
  await input.fill('الرحمن');
  await expect(
    page.locator('mark').filter({ hasText: 'ٱلرَّحْمَٰن' }).first()
  ).toBeVisible({ timeout: 10_000 });
});
