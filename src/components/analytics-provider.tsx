'use client';

import { useEffect } from 'react';
import { initAnalytics, identifyUser, resetUser } from '@/lib/analytics';
import { useSession } from 'next-auth/react';

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();

  useEffect(() => {
    initAnalytics();
  }, []);

  // Identify user when session changes
  useEffect(() => {
    if (status === 'authenticated' && session?.user) {
      identifyUser(session.user.id!, {
        email: session.user.email,
        name: session.user.name,
        provider: (session.user as { provider?: string }).provider,
      });
    } else if (status === 'unauthenticated') {
      resetUser();
    }
  }, [session, status]);

  return <>{children}</>;
}