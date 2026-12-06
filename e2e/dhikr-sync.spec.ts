import { expect, test } from '@playwright/test';

const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e@noor.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'NoorE2E!2026';

async function clearServerDhikrData(page: import('@playwright/test').Page) {
  const favorites = await page.request.get('/api/dhikr/favorites');
  if (favorites.ok()) {
    const body = (await favorites.json()) as { items: Array<{ contentId: string }> };
    for (const item of body.items) {
      await page.request.delete(
        `/api/dhikr/favorites?contentId=${encodeURIComponent(item.contentId)}`
      );
    }
  }
  const progress = await page.request.get('/api/dhikr/progress');
  if (progress.ok()) {
    const body = (await progress.json()) as { items: Array<{ contentId: string }> };
    for (const item of body.items) {
      await page.request.delete(
        `/api/dhikr/progress?contentId=${encodeURIComponent(item.contentId)}`
      );
    }
  }
}

test('signed-in favorites and listening progress sync to the account', async ({ page }) => {
  await page.goto('/en/login?callbackUrl=%2Fdhikr');
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/dhikr/);

  await clearServerDhikrData(page);
  await page.evaluate(() => localStorage.removeItem('noor-dhikr-user'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('group', { name: 'Filters' })).toBeVisible();
  const card = page.locator('article').filter({ hasText: 'SubhanAllah' }).first();

  try {
    await card.getByRole('button', { name: 'Add to favorites' }).click();
    await expect
      .poll(
        async () => {
          const response = await page.request.get('/api/dhikr/favorites');
          if (!response.ok()) return 0;
          const body = (await response.json()) as { items: unknown[] };
          return body.items.length;
        },
        { timeout: 15_000, intervals: [500, 1_000] }
      )
      .toBeGreaterThan(0);

    // Simulate a new device: clear the local store, reload, and let the sync
    // hook pull the account favorite back.
    await page.evaluate(() => localStorage.removeItem('noor-dhikr-user'));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(
      page
        .locator('article')
        .filter({ hasText: 'SubhanAllah' })
        .first()
        .getByRole('button', { name: 'Remove from favorites' })
    ).toBeVisible({ timeout: 15_000 });

    await page
      .locator('article')
      .filter({ hasText: 'SubhanAllah' })
      .first()
      .getByRole('button', { name: 'Listen', exact: true })
      .click();
    await expect(page.locator('[data-playing]')).not.toHaveAttribute(
      'data-playing',
      'none'
    );
    await page.waitForTimeout(2_500);
    await page.getByRole('button', { name: 'Pause', exact: true }).first().click();

    await expect
      .poll(
        async () => {
          const response = await page.request.get('/api/dhikr/progress');
          if (!response.ok()) return 0;
          const body = (await response.json()) as {
            items: Array<{ positionSec: number }>;
          };
          return body.items[0]?.positionSec ?? 0;
        },
        { timeout: 15_000, intervals: [500, 1_000] }
      )
      .toBeGreaterThan(0);
  } finally {
    await clearServerDhikrData(page);
  }
});
