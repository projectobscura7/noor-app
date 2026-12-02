import { describe, expect, it } from 'vitest';
import { isLocaleAgnosticPath, LOCALE_AGNOSTIC_PATHS } from '@/i18n/routing';

describe('locale-agnostic paths', () => {
  it('renders the newsletter confirmation outside the locale tree', () => {
    expect(isLocaleAgnosticPath('/newsletter/verify')).toBe(true);
  });

  it('keeps normal pages inside the locale tree', () => {
    expect(isLocaleAgnosticPath('/')).toBe(false);
    expect(isLocaleAgnosticPath('/en/blog')).toBe(false);
    expect(isLocaleAgnosticPath('/newsletter/verify/extra')).toBe(false);
    expect(isLocaleAgnosticPath('/newsletter')).toBe(false);
  });

  it('exports the canonical list used by the proxy', () => {
    expect(LOCALE_AGNOSTIC_PATHS).toContain('/newsletter/verify');
  });
});
