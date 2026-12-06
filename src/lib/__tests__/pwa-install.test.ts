/**
 * Installed-app detection tests.
 *
 * `isStandalone` runs in the browser; here `window` is stubbed so the
 * display-mode and iOS paths can be exercised in the Node test environment.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isStandalone } from '@/lib/pwa-install';

function stubWindow(matches: string[], iosStandalone = false) {
  vi.stubGlobal('window', {
    matchMedia: (query: string) => ({ matches: matches.includes(query) }),
    navigator: { standalone: iosStandalone },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isStandalone', () => {
  it.each(['standalone', 'window-controls-overlay', 'minimal-ui'])(
    'recognizes the %s display mode',
    (mode) => {
      stubWindow([`(display-mode: ${mode})`]);
      expect(isStandalone()).toBe(true);
    }
  );

  it('recognizes the iOS navigator.standalone flag', () => {
    stubWindow([], true);
    expect(isStandalone()).toBe(true);
  });

  it('returns false in a browser tab', () => {
    stubWindow([]);
    expect(isStandalone()).toBe(false);
  });

  it('does not treat browser fullscreen as an installed app', () => {
    stubWindow(['(display-mode: fullscreen)']);
    expect(isStandalone()).toBe(false);
  });
});
