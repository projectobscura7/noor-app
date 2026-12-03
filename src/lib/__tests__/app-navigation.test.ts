import { describe, expect, it } from 'vitest';
import {
  APP_NAV_ITEMS,
  APP_ROUTES,
  pathForView,
  viewForPath,
} from '@/lib/app-navigation';

describe('app navigation config', () => {
  it('puts the Library in the bottom nav and keeps Dhikr as a deep link', () => {
    expect(APP_NAV_ITEMS.map((item) => item.id)).toEqual([
      'home',
      'quran',
      'ebooks',
      'qibla',
      'calendar',
      'more',
    ]);
    expect(viewForPath('/dhikr')).toBe('tasbeeh');
    expect(pathForView('tasbeeh')).toBe('/dhikr');
  });

  it('round-trips every route and keeps paths unique', () => {
    const paths = APP_ROUTES.map((route) => route.path);
    expect(new Set(paths).size).toBe(paths.length);

    for (const route of APP_ROUTES) {
      expect(viewForPath(route.path)).toBe(route.view);
      expect(pathForView(route.view)).toBe(route.path);
    }
  });

  it('does not expose the settings panel as a URL', () => {
    expect(pathForView('more')).toBeUndefined();
    expect(viewForPath('/settings')).toBeUndefined();
  });
});
