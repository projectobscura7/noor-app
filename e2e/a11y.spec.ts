import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/**
 * Accessibility gate (UX-06).
 *
 * Runs axe on the public entry points and fails on critical/serious findings.
 * Colour contrast is included: the palette is part of the design system, so a
 * regression there is a real defect rather than noise.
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

for (const path of routes) {
  test(`${path} has no critical or serious accessibility violations`, async ({ page }) => {
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('load');
    // Let API-driven UI (prayer times, settings) settle, then give entrance
    // animations time so axe does not inspect a mid-transition subtree with
    // transient aria attributes or computed contrast.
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
  });
}
