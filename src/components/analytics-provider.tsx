'use client';

import { useEffect } from 'react';
import { initAnalytics, identifyUser, resetUser, trackPageView } from '@/lib/analytics';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';

export function AnalyticsProvider({
  children,
  enabled = false,
}: {
  children: React.ReactNode;
  enabled?: boolean;
}) {
  const { data: session, status } = useSession();
  const pathname = usePathname();

  useEffect(() => {
    if (enabled) initAnalytics();
  }, [enabled]);

  // Explicit, sanitized page views (providers' automatic capture is off).
  useEffect(() => {
    if (enabled) trackPageView(pathname);
  }, [enabled, pathname]);

  // Identify by id only; email/name are never sent to analytics providers.
  useEffect(() => {
    if (!enabled) return;
    if (status === 'authenticated' && session?.user) {
      identifyUser(session.user.id!);
    } else if (status === 'unauthenticated') {
      resetUser();
    }
  }, [enabled, session, status]);

  return <>{children}</>;
}