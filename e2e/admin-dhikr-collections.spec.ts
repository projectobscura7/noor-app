import { expect, test } from '@playwright/test';

const PASSWORD = process.env.ADMIN_PASSWORD ?? 'e2e-admin-password-123';

/**
 * Assigns a collection and the featured flag to the stable E2E SubhanAllah
 * fixture, verifies the public chips/rail, and restores it before finishing.
 * Editing the fixture avoids adding a transient card that other parallel Dhikr
 * tests could pick as their "first" item.
 */
test('admin creates a collection, features content, and the public screen shows it', async ({
  page,
}) => {
  const stamp = Date.now();
  const collectionName = `E2E collection ${stamp}`;
  let collectionId: string | null = null;

  await page.goto('/en/admin');
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page.getByText('Content Items')).toBeVisible();
  await page.getByRole('button', { name: 'Dhikr', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dhikr library', exact: true })).toBeVisible();

  try {
    await page.getByRole('tab', { name: 'Collections' }).click();
    await page.getByRole('button', { name: 'Add collection' }).click();
    await page.locator('#dhikr-collection-name').fill(collectionName);
    await page.getByRole('button', { name: 'Create collection' }).click();
    await expect(page.getByText(collectionName, { exact: true })).toBeVisible();

    const collections = await page.request.get('/api/admin/dhikr/collections');
    const collectionsBody = (await collections.json()) as {
      items: Array<{ id: string; name: string }>;
    };
    collectionId =
      collectionsBody.items.find((item) => item.name === collectionName)?.id ?? null;
    expect(collectionId).toBeTruthy();

    await page.getByRole('tab', { name: 'Content' }).click();
    await page.getByPlaceholder('Search Dhikr content...').fill('SubhanAllah');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Edit SubhanAllah', exact: true }).click();
    await page.getByRole('dialog').waitFor();

    const featured = page.locator('#dhikr-featured');
    if (!(await featured.isChecked())) await featured.click();
    const checkbox = page.locator(`#dhikr-collection-${collectionId}`);
    await checkbox.waitFor({ state: 'visible' });
    if (!(await checkbox.isChecked())) await checkbox.click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    await page.goto('/en/dhikr', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Featured', { exact: true }).first()).toBeVisible();
    await expect(
      page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
    ).toBeVisible();

    // Collections are surfaced publicly as the Category filter.
    const categoryTrigger = page.getByRole('button', { name: /^Filter by category:/ });
    await expect(categoryTrigger).toBeVisible();
    await categoryTrigger.click();
    const categoryOption = page.getByRole('menuitemradio', {
      name: new RegExp(`^${collectionName}`),
    });
    await expect(categoryOption).toBeVisible();
    await categoryOption.click();
    await expect(categoryTrigger).toHaveAccessibleName(new RegExp(collectionName));
    await expect(
      page.locator('article').filter({ hasText: 'SubhanAllah' }).first()
    ).toBeVisible();
    await expect(page.locator('article').filter({ hasText: 'Test Dua' })).toHaveCount(0);
  } finally {
    await page.goto('/en/admin');
    await page.getByRole('button', { name: 'Dhikr', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dhikr library', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: 'Content' }).click();
    await page.getByPlaceholder('Search Dhikr content...').fill('SubhanAllah');
    await page.waitForTimeout(500);
    await page.getByRole('button', { name: 'Edit SubhanAllah', exact: true }).click();
    await page.getByRole('dialog').waitFor();

    const featured = page.locator('#dhikr-featured');
    if (await featured.isChecked()) await featured.click();
    if (collectionId) {
      const checkbox = page.locator(`#dhikr-collection-${collectionId}`);
      if (await checkbox.isChecked()) await checkbox.click();
    }
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('dialog')).toBeHidden();

    if (collectionId) {
      await page.request.delete(`/api/admin/dhikr/collections/${collectionId}`);
    }
  }
});
