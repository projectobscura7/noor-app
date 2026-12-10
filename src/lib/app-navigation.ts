import type { NoorViewType } from '@/stores/useNoorStore';

/**
 * Single source of truth for the app shell's views, routes and navigation.
 *
 * Adding a screen means adding one entry here: the sidebar, mobile bottom nav
 * and the URL ↔ view synchronisation in NoorAppWrapper all derive from this
 * list. Screens that exist as deep links but are not in the bottom nav (such
 * as Dhikr after Library took its slot) keep `inNav: false`.
 */
export type AppRouteView =
  | 'prayer-times'
  | 'quran'
  | 'dhikr'
  | 'qibla'
  | 'ebooks'
  | 'calendar'
  | 'zakat';

export type AppPath =
  | '/prayer-times'
  | '/quran'
  | '/dhikr'
  | '/qibla'
  | '/ebooks'
  | '/calendar'
  | '/zakat';

export interface AppRoute {
  view: NoorViewType;
  path: AppPath;
  labelKey: string;
  inNav: boolean;
}

export interface AppNavItem {
  id: NoorViewType;
  labelKey: string;
  path?: AppPath;
}

export const APP_ROUTES = [
  { view: 'home', path: '/prayer-times', labelKey: 'nav.home', inNav: true },
  { view: 'quran', path: '/quran', labelKey: 'nav.quran', inNav: true },
  { view: 'ebooks', path: '/ebooks', labelKey: 'nav.books', inNav: true },
  { view: 'dhikr', path: '/dhikr', labelKey: 'nav.dhikr', inNav: true },
  { view: 'qibla', path: '/qibla', labelKey: 'nav.qibla', inNav: true },
  { view: 'calendar', path: '/calendar', labelKey: 'nav.calendar', inNav: true },
  // Reachable from Settings and as a deep link; the bottom nav is full.
  { view: 'zakat', path: '/zakat', labelKey: 'zakat.title', inNav: false },
] as const satisfies readonly AppRoute[];

/** Bottom-nav order (plus the settings panel, which has no route). */
export const APP_NAV_ITEMS: readonly AppNavItem[] = [
  ...APP_ROUTES.filter((route) => route.inNav).map(({ view, labelKey, path }) => ({
    id: view,
    labelKey,
    path,
  })),
  { id: 'more', labelKey: 'nav.settings' },
];

const pathToView = Object.fromEntries(
  APP_ROUTES.map((route) => [route.path, route.view])
) as Record<string, NoorViewType | undefined>;

const viewToPath = Object.fromEntries(
  APP_ROUTES.map((route) => [route.view, route.path])
) as Partial<Record<NoorViewType, AppPath>>;

/** Resolve a locale-less pathname (e.g. `/quran`) to its shell view. */
export function viewForPath(pathname: string): NoorViewType | undefined {
  return pathToView[pathname];
}

/** Resolve a shell view to the route it should keep in the address bar. */
export function pathForView(view: NoorViewType): AppPath | undefined {
  return viewToPath[view];
}
