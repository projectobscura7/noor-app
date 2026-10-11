'use client';

import { useEffect } from 'react';
import LandingPage from '@/components/landing/LandingPage';
import { isStandalone } from '@/lib/pwa-install';

interface LandingPageClientProps {
  locale: string;
}

export default function LandingPageClient({ locale }: LandingPageClientProps) {
  // The installed PWA must open the APP, never the marketing website.
  // Chrome re-reads the manifest on launch, but installations created with an
  // older `start_url` can still land on `/` — bounce them into the app shell.
  useEffect(() => {
    if (isStandalone()) {
      window.location.replace(`/${locale}/prayer-times`);
    }
  }, [locale]);

  const navigateToApp = () => {
    window.location.href = `/${locale}/account`;
  };

  return <LandingPage onOpenApp={navigateToApp} locale={locale} />;
}