'use client';

import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { SettingsProvider } from '@/lib/app-settings';
import NoorShell from '@/components/noor/NoorShell';
import { useQuranSync } from '@/hooks/use-quran-sync';
import { useLocalPrayerLog } from '@/hooks/use-local-prayer-log';
import { usePathname, useRouter } from '@/i18n/request';

type AppViewType = 'prayer-times' | 'quran' | 'dhikr' | 'qibla' | 'ebooks' | 'calendar';

const routeToView: Record<AppViewType, NoorViewType> = {
  'prayer-times': 'home',
  'quran': 'quran',
  'dhikr': 'tasbeeh',
  'qibla': 'qibla',
  'ebooks': 'ebooks',
  'calendar': 'calendar',
};

/** In-app view ↔ website route, so Back and deep links stay in sync. */
const viewToPath: Partial<
  Record<NoorViewType, '/prayer-times' | '/quran' | '/dhikr' | '/qibla' | '/calendar' | '/ebooks'>
> = {
  home: '/prayer-times',
  quran: '/quran',
  tasbeeh: '/dhikr',
  qibla: '/qibla',
  calendar: '/calendar',
  ebooks: '/ebooks',
};

const pathToView: Partial<Record<string, NoorViewType>> = {
  '/prayer-times': 'home',
  '/quran': 'quran',
  '/dhikr': 'tasbeeh',
  '/qibla': 'qibla',
  '/calendar': 'calendar',
  '/ebooks': 'ebooks',
};

export default function NoorAppWrapper({
  locale,
  initialView
}: {
  locale: string;
  initialView?: AppViewType
}) {
  const setCurrentView = useNoorStore((s) => s.setCurrentView);
  const currentView = useNoorStore((s) => s.currentView);
  const pathname = usePathname();
  const router = useRouter();
  const syncedOnceRef = useRef(false);

  // Pull/push bookmarks, collections and reading progress for signed-in users.
  useQuranSync();
  // Reconcile prayer logs (dirty-date uploads + account isolation).
  useLocalPrayerLog();

  // The Quran views (ReaderView, SearchView, TafsirPanel, TranslationsLibrary)
  // use TanStack Query. Without this provider they crash at render with
  // "No QueryClient set, use QueryClientProvider to set one".
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            gcTime: 5 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  useEffect(() => {
    if (initialView && routeToView[initialView]) {
      setCurrentView(routeToView[initialView]);
    }
  }, [initialView, setCurrentView]);

  // URL → view (deep link or browser Back). This must run only when the
  // pathname changes — depending on `currentView` made it fire after every
  // in-app nav click and revert the view to the one implied by the old URL
  // before the view→URL effect could push the new route. Read the live store
  // value so the effect never closes over a stale view.
  useEffect(() => {
    const view = pathToView[pathname];
    if (view && view !== useNoorStore.getState().currentView) setCurrentView(view);
  }, [pathname, setCurrentView]);

  // View → URL (bottom nav/sidebar). Skip the first render: the incoming URL
  // already determines the initial view.
  // Read the live store value instead of the render closure: in development
  // React StrictMode re-invokes effects before the state update re-renders, so
  // the closure still holds the previous view and would push the previous
  // page's URL, bouncing between /quran and /prayer-times forever.
  useEffect(() => {
    if (!syncedOnceRef.current) {
      syncedOnceRef.current = true;
      return;
    }
    const view = useNoorStore.getState().currentView;
    const target = viewToPath[view];
    if (target && pathname !== target) {
      router.push(target);
    }
  }, [currentView, pathname, router]);

  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <NoorShell />
      </SettingsProvider>
    </QueryClientProvider>
  );
}
