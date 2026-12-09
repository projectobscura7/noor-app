import { createHmac } from 'crypto';
import { expect, test } from '@playwright/test';

/**
 * Admin Books: server-side search, category/language filters, pagination,
 * catalog-wide stats and the cover-image field. The E2E database is seeded
 * with 26 deterministic books by prepare-db.mjs.
 *
 * The admin auth endpoint allows 5 logins/minute per IP and the other admin
 * specs already use those attempts, so this spec sets the same signed session
 * cookie directly instead of logging in through the form.
 */
const ADMIN_SECRET =
  process.env.ADMIN_SECRET ?? 'e2e-admin-secret-0123456789abcdef';
const TOKEN_VERSION = process.env.ADMIN_TOKEN_VERSION ?? '1';
const BASE_URL =
  process.env.E2E_BASE_URL ??
  `http://127.0.0.1:${process.env.E2E_PORT ?? '3100'}`;

function adminSessionToken(): string {
  const exp = Date.now() + 8 * 60 * 60 * 1000;
  const signature = createHmac('sha256', ADMIN_SECRET)
    .update(`${exp}.${TOKEN_VERSION}`)
    .digest('hex');
  return `noor.${exp}.${signature}`;
}

async function openAdminBooks(page: import('@playwright/test').Page) {
  await page.context().addCookies([
    {
      name: 'noor_admin_session',
      value: adminSessionToken(),
      url: BASE_URL,
      httpOnly: true,
      sameSite: 'Strict',
    },
  ]);
  // The panel keeps a client-side authenticated flag in addition to the
  // HttpOnly cookie, so seed it too (login itself is covered by admin.spec).
  await page.addInitScript(() => {
    localStorage.setItem(
      'noor-admin-auth',
      JSON.stringify({
        state: {
          isAuthenticated: true,
          sidebarOpen: true,
          activeSection: 'dashboard',
        },
        version: 1,
      })
    );
  });
  await page.goto('/en/admin');
  await expect(page.getByText('Content Items')).toBeVisible();

  await page.getByRole('button', { name: 'Books', exact: true }).click();
  await expect(page.getByText('All Books')).toBeVisible();
  await expect(page.getByTestId('admin-ebook-row').first()).toBeVisible({
    timeout: 15_000,
  });
}

test('searches, filters and paginates the admin catalog', async ({ page }) => {
  await openAdminBooks(page);

  await expect(page.getByTestId('admin-stat-total-books')).toHaveText('26');
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(25);
  await expect(page.getByText(/Showing 1.25 of 26/)).toBeVisible();

  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(1);
  await expect(page.getByText(/Showing 26.26 of 26/)).toBeVisible();

  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(25);

  // Server-side search resets to page 0 and narrows the list.
  await page.getByPlaceholder('Search books...').fill('E2E Book 26');
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(1);
  await expect(
    page.getByTestId('admin-ebook-row').filter({ hasText: 'E2E Book 26' })
  ).toBeVisible();

  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(25);

  // Category filter.
  await page.getByRole('combobox', { name: 'Filter by category' }).click();
  await page.getByRole('option', { name: 'E2E Hadith' }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(10);

  await page.getByRole('combobox', { name: 'Filter by category' }).click();
  await page.getByRole('option', { name: 'All Categories' }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(25);

  // Language filter.
  await page.getByRole('combobox', { name: 'Filter by language' }).click();
  await page.getByRole('option', { name: /^English/ }).click();
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(13);
});

test('edits and clears a cover image URL', async ({ page }) => {
  await openAdminBooks(page);

  await page.getByPlaceholder('Search books...').fill('E2E Book 26');
  await expect(page.getByTestId('admin-ebook-row')).toHaveCount(1);

  await page.getByRole('button', { name: 'Edit E2E Book 26' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.locator('#edit-cover').fill('https://example.com/cover.jpg');
  await dialog.getByRole('button', { name: 'Save Changes' }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: 'Edit E2E Book 26' }).click();
  await expect(page.locator('#edit-cover')).toHaveValue(
    'https://example.com/cover.jpg'
  );
  await page.locator('#edit-cover').fill('');
  await page.getByRole('dialog').getByRole('button', { name: 'Save Changes' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
});
