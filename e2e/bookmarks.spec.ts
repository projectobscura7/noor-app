import { expect, test } from '@playwright/test';

/**
 * Authenticated bookmark flow: sign in → open the reader → bookmark an ayah →
 * the per-account sync hook pushes it to /api/bookmarks.
 *
 * The upstream Quran API is intercepted so the test is deterministic; the
 * bookmark API itself runs for real against the seeded database.
 */
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e@noor.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'NoorE2E!2026';

const SURAH = {
  number: 1,
  name: 'سُورَةُ الفَاتِحَةِ',
  englishName: 'Al-Fatihah',
  englishNameTranslation: 'The Opening',
  revelationType: 'Meccan',
  numberOfAyahs: 2,
  ayahs: [
    {
      number: 1,
      text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      numberInSurah: 1,
      juz: 1,
      manzil: 1,
      page: 1,
      ruku: 1,
      hizbQuarter: 1,
      sajda: false,
    },
    {
      number: 2,
      text: 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ',
      numberInSurah: 2,
      juz: 1,
      manzil: 1,
      page: 1,
      ruku: 1,
      hizbQuarter: 1,
      sajda: false,
    },
  ],
};

test('bookmarks an ayah and syncs it to the signed-in account', async ({ page }) => {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        code: 200,
        status: 'OK',
        data: SURAH,
        translations: [{ id: 'en.sahih', data: SURAH }],
        translation: SURAH,
      }),
    });
  });

  await page.goto('/en/login?callbackUrl=%2Fquran');
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/quran/);

  // Start without server-side bookmarks for this surah or a local copy. Both
  // are accounted for so a repeated run against the same server stays green.
  const existing = await page.request.get('/api/bookmarks');
  if (existing.ok()) {
    const rows = (await existing.json()) as Array<{ id: string; surahNumber: number }>;
    for (const row of rows) {
      if (row.surahNumber === 1) {
        await page.request.delete(`/api/bookmarks?id=${encodeURIComponent(row.id)}`);
      }
    }
  }
  await page.evaluate(() => localStorage.removeItem('quran-app-storage'));
  await page.reload();

  // Enter the reader (the Quran app opens on the surah list by default).
  await page.getByRole('button', { name: /Read the Quran/ }).click();
  await expect(page.getByText('بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ').first()).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole('button', { name: 'Bookmark', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Remove bookmark', exact: true }).first()).toBeVisible();

  // useQuranSync debounces ~1.5s before pushing dirty bookmarks. The reader may
  // expose the first action on ayah 2, so assert on the surah that was cleared.
  await expect
    .poll(
      async () => {
        const res = await page.request.get('/api/bookmarks');
        if (!res.ok()) return null;
        const rows = (await res.json()) as Array<{ surahNumber: number; ayahNumber: number }>;
        return rows.some((row) => row.surahNumber === 1);
      },
      { timeout: 15_000, intervals: [500, 1000] }
    )
    .toBe(true);
});
