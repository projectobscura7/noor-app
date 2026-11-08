'use client';

import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { SettingsProvider } from '@/lib/app-settings';
import NoorShell from '@/components/noor/NoorShell';

type AppViewType = 'prayer-times' | 'quran' | 'dhikr' | 'qibla' | 'ebooks' | 'calendar';

const routeToView: Record<AppViewType, NoorViewType> = {
  'prayer-times': 'home',
  'quran': 'quran',
  'dhikr': 'tasbeeh',
  'qibla': 'qibla',
  'ebooks': 'home', // Ebooks are in the 'more' menu
  'calendar': 'home', // Calendar is in prayer section
};

export default function NoorAppWrapper({
  locale,
  initialView
}: {
  locale: string;
  initialView?: AppViewType
}) {
  const setCurrentView = useNoorStore((s) => s.setCurrentView);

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

  return (
    <QueryClientProvider client={queryClient}>
      <SettingsProvider>
        <NoorShell />
      </SettingsProvider>
    </QueryClientProvider>
  );
}
