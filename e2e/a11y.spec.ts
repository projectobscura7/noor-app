import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { ADMIN_STATE } from './auth-state';

/**
 * Accessibility gate (UX-06).
 *
 * Runs axe on the public entry points and the authenticated admin panel, and
 * fails on critical/serious findings. Colour contrast is included: the palette
 * is part of the design system, so a regression there is a real defect rather
 * than noise.
 */
const routes = [
  '/en',
  '/en/quran',
  '/en/prayer-times',
  '/en/qibla',
  '/en/ebooks',
  '/en/dhikr',
  '/en/calendar',
  '/en/zakat',
  '/en/login',
  '/en/terms',
  '/en/privacy',
];

async function expectNoBlockingA11y(page: Page) {
  // Let API-driven UI settle, then give entrance animations time so axe does
  // not inspect a mid-transition subtree with transient aria attributes or
  // computed contrast.
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  await page.waitForTimeout(500);

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();

  const blocking = results.violations
    .filter((violation) => violation.impact === 'critical' || violation.impact === 'serious')
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.length,
      help: violation.help,
      // First few selectors/markup make a failure actionable in CI output.
      targets: violation.nodes
        .slice(0, 3)
        .map((node) => `${node.target.join(' ')} :: ${node.html.slice(0, 120)}`),
    }));

  expect(blocking).toEqual([]);
}

for (const path of routes) {
  test(`${path} has no critical or serious accessibility violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('load');
    await expectNoBlockingA11y(page);
  });
}

test.describe('admin panel', () => {
  // The shared session is created once by global-setup.ts.
  test.use({ storageState: ADMIN_STATE });

  test('admin screens have no critical or serious accessibility violations', async ({ page }) => {
    await page.goto('/en/admin', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Content Items')).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Media', exact: true }).click();
    await expect(page.getByText('Drop files here or click to upload')).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Books', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Upload New Book' })).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Dhikr', exact: true }).click();
    await expect(page.getByText('Dhikr library')).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Users', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'User Management' })).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Feedback', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Feedback Inbox' })).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Jobs', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Background Jobs' })).toBeVisible();
    await expectNoBlockingA11y(page);

    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await expect(page.getByText('Feature Flags')).toBeVisible();
    await expectNoBlockingA11y(page);
  });
});
