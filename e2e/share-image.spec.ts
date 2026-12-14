import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * Share sheet verse image export: the card is rendered client-side with Canvas
 * 2D and either copied to the clipboard or downloaded as a PNG.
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

function payload() {
  return JSON.stringify({
    code: 200,
    status: 'OK',
    data: SURAH_ONE,
    translations: [{ id: 'en.sahih', data: SURAH_ONE }],
    translation: SURAH_ONE,
  });
}

async function openShareSheet(page: Page) {
  await page.goto('/en/quran', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-noor-ready="true"]', { timeout: 15_000 });
  await page.getByRole('button', { name: /Read the Quran/ }).click();
  await expect(page.getByText(ALHAMDULILLAH).first()).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Share', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Share Verse' })).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/quran\/surah\/1\?/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: payload(),
    });
  });
});

test('downloads a rendered PNG when clipboard images are unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    try {
      Object.defineProperty(window, 'ClipboardItem', { value: undefined, configurable: true });
    } catch {
      // Already non-configurable — the browser clipboard path is unavailable in headless anyway.
    }
  });
  await openShareSheet(page);

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Copy Image/ }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/^noor-1-\d+\.png$/);
  const filePath = await download.path();
  expect(filePath).not.toBeNull();
  const bytes = readFileSync(filePath!);
  // PNG signature.
  expect(Array.from(bytes.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // IHDR width/height (big-endian).
  expect(bytes.readUInt32BE(16)).toBe(1080);
  expect(bytes.readUInt32BE(20)).toBeGreaterThan(600);
  await expect(page.getByText('Verse image downloaded').first()).toBeVisible();
});

test('copies the rendered PNG to the clipboard when supported', async ({ page }) => {
  await page.addInitScript(() => {
    class FakeClipboardItem {
      items: Record<string, Blob>;
      constructor(items: Record<string, Blob>) {
        this.items = items;
      }
    }
    Object.defineProperty(window, 'ClipboardItem', {
      value: FakeClipboardItem,
      configurable: true,
    });
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        write: async (items: FakeClipboardItem[]) => {
          (window as unknown as { __copied?: FakeClipboardItem[] }).__copied = items;
        },
        writeText: async () => undefined,
      },
      configurable: true,
    });
  });
  await openShareSheet(page);

  await page.getByRole('button', { name: /Copy Image/ }).click();
  await expect(page.getByText('Verse image copied to clipboard').first()).toBeVisible();

  const copied = await page.evaluate(() => {
    const items = (window as unknown as { __copied?: { items: Record<string, Blob> }[] }).__copied;
    const blob = items?.[0]?.items?.['image/png'];
    return blob ? { type: blob.type, size: blob.size } : null;
  });
  expect(copied).not.toBeNull();
  expect(copied?.type).toBe('image/png');
  expect(copied?.size ?? 0).toBeGreaterThan(1000);
});
