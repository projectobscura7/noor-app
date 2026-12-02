'use client';

import { useEffect, useState } from 'react';
import { initAnalytics, identifyUser, resetUser, trackPageView } from '@/lib/analytics';
import { useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';

export function AnalyticsProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  // The root layout is static, so the admin opt-in is read at runtime instead
  // of being baked in at build time. Anything uncertain stays disabled.
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/analytics-enabled', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : { enabled: false }))
      .then((data: { enabled?: boolean }) => {
        if (!cancelled) setEnabled(data.enabled === true);
      })
      .catch(() => {
        if (!cancelled) setEnabled(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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