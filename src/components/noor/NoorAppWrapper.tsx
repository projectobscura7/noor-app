'use client';

import { useEffect } from 'react';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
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

  useEffect(() => {
    if (initialView && routeToView[initialView]) {
      setCurrentView(routeToView[initialView]);
    }
  }, [initialView, setCurrentView]);

  return <NoorShell />;
}