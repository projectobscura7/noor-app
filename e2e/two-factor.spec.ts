import { expect, test, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { generateTotpCode, totpStepAt } from '../src/lib/two-factor';

/**
 * TOTP two-factor authentication, end to end.
 *
 * Uses a dedicated seeded account (`e2e-2fa@noor.test`) so an interrupted
 * enrollment can never lock the shared E2E user out of the other specs. The
 * seed script (`scripts/e2e/prepare-db.mjs`) resets both 2FA columns before
 * every run. A locally saved secret lets a Playwright retry recover if a
 * previous attempt failed after enabling 2FA but before cleanup completed.
 */
const EMAIL = process.env.E2E_2FA_USER_EMAIL ?? 'e2e-2fa@noor.test';
const PASSWORD = process.env.E2E_USER_PASSWORD ?? 'NoorE2E!2026';
const SECRET_FILE = 'e2e/.auth/two-factor-secret.txt';

// The E2E server trusts one proxy hop; give this spec its own client IP so its
// three login POSTs never eat into the shared 10/min login bucket.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '198.51.100.77' } });

function freshCode(secret: string): string {
  // ±1 step window tolerates a boundary rollover between generation and POST.
  return generateTotpCode(secret, totpStepAt());
}

function readStoredSecret(): string | null {
  try {
    if (!existsSync(SECRET_FILE)) return null;
    const value = readFileSync(SECRET_FILE, 'utf8').trim();
    return value || null;
  } catch {
    return null;
  }
}

function storeSecret(secret: string) {
  mkdirSync('e2e/.auth', { recursive: true });
  writeFileSync(SECRET_FILE, secret, 'utf8');
}

function clearStoredSecret() {
  try {
    rmSync(SECRET_FILE, { force: true });
  } catch {
    // best effort
  }
}

async function fillAndSubmitPassword(page: Page) {
  await page.goto('/en/login');
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

/** Submit email+password and report whether the app asked for a 2FA code. */
async function signIn(page: Page): Promise<'account' | 'two-factor'> {
  await fillAndSubmitPassword(page);
  await Promise.race([
    page.waitForURL(/\/en\/account/, { timeout: 15_000 }),
    page.locator('#twoFactorCode').waitFor({ state: 'visible', timeout: 15_000 }),
  ]);
  return page.url().includes('/en/account') ? 'account' : 'two-factor';
}

async function signOut(page: Page) {
  // The E2E server sets NEXTAUTH_URL to an https placeholder, so the UI logout
  // navigates the tab to an unreachable host. Use the same NextAuth signout
  // endpoint through the browser context's cookie jar, then load /en/login.
  const csrfRes = await page.request.get('/api/auth/csrf');
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const res = await page.request.post('/api/auth/signout', {
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    data: new URLSearchParams({ csrfToken, json: 'true' }).toString(),
  });
  expect(res.ok()).toBeTruthy();
  await page.goto('/en/login');
}

/** Best-effort API sign-in used only by cleanup when the UI session is gone. */
async function apiSignIn(page: Page, clearCode: () => string) {
  const csrfRes = await page.request.get('/api/auth/csrf');
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const form = new URLSearchParams({
    csrfToken,
    email: EMAIL,
    password: PASSWORD,
    json: 'true',
    twoFactorCode: clearCode(),
  });
  await page.request.post('/api/auth/callback/credentials', {
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    data: form.toString(),
  });
}

test.describe('two-factor authentication', () => {
  test('explains that OAuth is blocked when two-factor is enabled', async ({ page }) => {
    await page.goto('/en/login?error=TwoFactorRequired');
    await expect(
      page.getByText(
        'Two-factor authentication is enabled for this account. Sign in with your email, password and authentication code instead.'
      )
    ).toBeVisible();
  });

  test('enrolls an authenticator, requires the code at login and disables 2FA', async ({ page }) => {
    let secret: string | null = null;
    try {
      // Self-heal a previous interrupted attempt: if the dedicated account is
      // already protected, finish that login with the saved secret and turn
      // 2FA off before starting a fresh enrollment.
      const leftover = readStoredSecret();
      if ((await signIn(page)) === 'two-factor') {
        if (!leftover) {
          throw new Error(
            'The seeded 2FA account is protected but no saved secret exists. Reset the E2E database.'
          );
        }
        await page.fill('#twoFactorCode', freshCode(leftover));
        await page.getByRole('button', { name: 'Verify code' }).click();
        await expect(page).toHaveURL(/\/en\/account/);
        const cleanupRes = await page.request.post('/api/auth/2fa/disable', {
          data: { password: PASSWORD, code: freshCode(leftover) },
        });
        expect(cleanupRes.ok()).toBeTruthy();
        clearStoredSecret();
        await signOut(page);
        expect(await signIn(page)).toBe('account');
      } else {
        // A stale file from a run that already got reset by prepare-db.
        clearStoredSecret();
      }
      await expect(page).toHaveURL(/\/en\/account/);
      await page.goto('/en/account?tab=security');

      // ── Enroll ────────────────────────────────────────────────────────────
      const enableButton = page.getByRole('button', { name: 'Enable 2FA' });
      await expect(enableButton).toBeVisible();
      await enableButton.click();

      // Setup begins with password re-authentication; Enter submits the form.
      await expect(page.locator('#twoFactorSetupPassword')).toBeVisible();
      await page.fill('#twoFactorSetupPassword', PASSWORD);
      await page.getByRole('button', { name: 'Continue' }).click();

      const secretEl = page.getByTestId('two-factor-secret');
      await expect(secretEl).toBeVisible();
      const secretText = (await secretEl.textContent())?.trim() ?? '';
      expect(secretText).toMatch(/^[A-Z2-7]{32}$/);
      secret = secretText;
      storeSecret(secret);

      await page.fill('#twoFactorSetupCode', freshCode(secret));
      await page.getByRole('button', { name: 'Verify and enable' }).click();

      const recoveryList = page.getByTestId('recovery-codes').locator('li');
      await expect(recoveryList).toHaveCount(8);
      await expect(recoveryList.first()).toHaveText(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
      await page.getByRole('button', { name: "I've saved these codes" }).click();
      await expect(page.getByRole('button', { name: 'Disable 2FA' })).toBeVisible();

      // ── Log in with the second factor ─────────────────────────────────────
      await signOut(page);
      expect(await signIn(page)).toBe('two-factor');

      const codeInput = page.locator('#twoFactorCode');
      await expect(codeInput).toBeVisible();
      await expect(page).toHaveURL(/\/en\/login/);
      await codeInput.fill(freshCode(secret));
      await page.getByRole('button', { name: 'Verify code' }).click();
      await expect(page).toHaveURL(/\/en\/account/);

      // ── Disable ───────────────────────────────────────────────────────────
      await page.goto('/en/account?tab=security');
      await page.getByRole('button', { name: 'Disable 2FA' }).click();
      await expect(page.locator('#twoFactorDisablePassword')).toBeVisible();
      await page.fill('#twoFactorDisablePassword', PASSWORD);
      await page.fill('#twoFactorDisableCode', freshCode(secret));
      await page.getByRole('button', { name: 'Disable 2FA' }).click();

      await expect(page.getByRole('button', { name: 'Enable 2FA' })).toBeVisible();
      await expect(page.getByText('Two-factor authentication is disabled')).toBeVisible();
      secret = null;
      clearStoredSecret();
    } finally {
      if (secret) {
        try {
          let res = await page.request.post('/api/auth/2fa/disable', {
            data: { password: PASSWORD, code: freshCode(secret) },
          });
          if (!res.ok()) {
            await apiSignIn(page, () => freshCode(secret!));
            res = await page.request.post('/api/auth/2fa/disable', {
              data: { password: PASSWORD, code: freshCode(secret) },
            });
          }
          if (res.ok()) clearStoredSecret();
          else console.warn('[two-factor e2e] cleanup disable failed:', res.status());
        } catch (err) {
          // The saved secret lets the next Playwright retry recover.
          console.warn('[two-factor e2e] cleanup error:', String(err).slice(0, 200));
        }
      }
    }
  });
});
