import { expect, test } from '@playwright/test';

/**
 * Authenticated account flows (requires the seeded E2E user).
 *
 * The E2E server wrapper creates the user (`e2e@noor.test`) in its dedicated
 * database and resets that user's rows before every run.
 */
const EMAIL = process.env.E2E_USER_EMAIL ?? 'e2e@noor.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'NoorE2E!2026';

test.describe('account session', () => {
  test('unauthenticated visitors are sent to the login page', async ({ page }) => {
    await page.goto('/en/account');
    await expect(page).toHaveURL(/\/en\/login/);
    await expect(page.locator('#email')).toBeVisible();
  });

  test('account data export rejects unauthenticated requests', async ({ request }) => {
    const res = await request.get('/api/auth/user/export');
    expect(res.status()).toBe(401);
  });

  test('exports account data as a downloadable JSON file', async ({ page }) => {
    await page.goto('/en/login');
    await page.fill('#email', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/account/);

    await page.goto('/en/account?tab=security');
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Download My Data' }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^noor-data-export-\d{4}-\d{2}-\d{2}\.json$/);

    const stream = await download.createReadStream();
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    expect(data.formatVersion).toBe(1);
    expect(data.account.email).toBe(EMAIL);
    expect(data.data).toHaveProperty('bookmarks');
    expect(data.data).toHaveProperty('readingProgress');
    expect(data.data).toHaveProperty('prayerLogs');
    expect(data.data).toHaveProperty('dhikrSessions');

    await expect(page.getByText('Your data export has been downloaded')).toBeVisible();
  });

  test('deleting the account wipes personal data stored on the device', async ({ page }) => {
    await page.goto('/en/login');
    await page.fill('#email', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/account/);

    // Seed representative personal data plus one device preference.
    await page.evaluate(() => {
      localStorage.setItem('quran-app-storage', '{"state":{"bookmarks":[{"id":"b1"}]},"version":3}');
      localStorage.setItem('noor-zakat-v1', '{"basis":"gold","currency":"USD","form":{"cash":"1000"}}');
      localStorage.setItem('noor-prayer-logs', '[{"date":"2026-01-01","fajr":true}]');
      localStorage.setItem('noor-pdf-bookmarks-book-1', '[1,2]');
      localStorage.setItem('noor-install-dismissed', 'true');
    });

    // The real DELETE is mocked so the seeded user survives the rest of the
    // suite; the UI handler still runs its local cleanup + navigation.
    await page.route('**/api/auth/user', async (route) => {
      if (route.request().method() === 'DELETE') {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, message: 'Account deleted' }),
        });
      } else {
        await route.continue();
      }
    });

    await page.goto('/en/account?tab=security');
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByRole('button', { name: 'Delete Account' }).click();

    await page.waitForURL((url) => url.pathname === '/' || url.pathname === '/en' || url.pathname === '/en/');

    const storage = await page.evaluate(() => ({
      quran: localStorage.getItem('quran-app-storage'),
      zakat: localStorage.getItem('noor-zakat-v1'),
      prayerLogs: localStorage.getItem('noor-prayer-logs'),
      pdfBookmarks: localStorage.getItem('noor-pdf-bookmarks-book-1'),
      installDismissed: localStorage.getItem('noor-install-dismissed'),
    }));
    expect(storage).toEqual({
      quran: null,
      zakat: null,
      prayerLogs: null,
      pdfBookmarks: null,
      installDismissed: 'true',
    });
  });

  test('shows an actionable error after a denied OAuth sign-in', async ({ page }) => {
    await page.goto('/en/login?error=AccessDenied');
    await expect(
      page.getByText(
        'Sign-in was denied. Verify the email on your Google or GitHub account and try again.'
      )
    ).toBeVisible();
  });

  test('signs in, edits the profile, survives a reload and signs out', async ({ page }) => {
    await page.goto('/en/login');
    await page.fill('#email', EMAIL);
    await page.fill('#password', PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page).toHaveURL(/\/en\/account/);
    await expect(page.locator('#email')).toHaveValue(EMAIL);
    await expect(page.locator('#name')).toHaveValue('E2E User');

    // Profile update goes through PATCH /api/auth/user and is reflected in the
    // refreshed JWT, so it must survive a full page load.
    const updatedName = `E2E User ${Date.now()}`;
    await page.locator('#name').fill(updatedName);
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Profile updated')).toBeVisible();

    await page.reload();
    await expect(page).toHaveURL(/\/en\/account/);
    await expect(page.locator('#name')).toHaveValue(updatedName);

    await page.getByRole('button', { name: 'User menu' }).click();
    const signOutRequest = page.waitForResponse(
      (res) => res.url().includes('/api/auth/signout') && res.request().method() === 'POST'
    );
    await page.getByRole('button', { name: 'Logout' }).click();
    // NextAuth's redirect callback absolutizes the callback URL against
    // NEXTAUTH_URL, which must be an https placeholder for production env
    // validation. The sign-out POST still clears the cookie; the original tab
    // navigates to that placeholder, so verify the cleared session in a fresh
    // tab from the same context instead of racing that navigation.
    await signOutRequest;
    const guest = await page.context().newPage();
    await guest.goto('/en', { waitUntil: 'domcontentloaded' });
    await expect(guest).toHaveURL(/\/en\/?$/);

    // The session cookie is gone: the protected area redirects again.
    await guest.goto('/en/account');
    await expect(guest).toHaveURL(/\/en\/login/);
    await guest.close();
  });
});
