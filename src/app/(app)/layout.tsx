'use client';

import { useSession } from 'next-auth/react';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useTheme } from 'next-themes';
import { useTranslations } from 'next-intl';
import GalaxyBackgroundClient from '@/app/(auth)/GalaxyBackgroundClient';
import UserMenu from '@/components/auth/UserMenu';
import { Link, useRouter } from '@/i18n/request';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();
  const t = useTranslations('account');
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace({ pathname: '/login', query: { callbackUrl: '/account' } });
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="relative z-10 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  // Galaxy background is a dark-theme visual; hide it in light mode
  // (admin renders its own dark surface and covers it anyway).
  const showGalaxy = mounted && resolvedTheme !== 'light';

  return (
    <div className="min-h-screen safe-area-page bg-background text-foreground relative overflow-hidden">
      {showGalaxy && <GalaxyBackgroundClient />}
      <header className="relative z-20 border-b border-border bg-background/70 backdrop-blur-2xl sticky top-[env(safe-area-inset-top,0px)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href={{ pathname: '/account' }} className="flex items-center gap-2.5" aria-label="Noor home">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-white">
                <path d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z" fill="currentColor" />
              </svg>
            </div>
            <span className="text-base font-bold tracking-tight">
              <span className="bg-gradient-to-r from-amber-700 to-amber-500 dark:from-[#D4A574] dark:to-[#F5DEB3] bg-clip-text text-transparent">Noor</span>
            </span>
          </Link>
          <nav className="flex items-center gap-4">
            <Link href={{ pathname: '/account', query: { tab: 'profile' } }} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{t('profile')}</Link>
            <Link href={{ pathname: '/account', query: { tab: 'preferences' } }} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{t('preferences')}</Link>
            <Link href={{ pathname: '/account', query: { tab: 'security' } }} className="text-sm text-muted-foreground hover:text-foreground transition-colors">{t('security')}</Link>
            <UserMenu compact />
          </nav>
        </div>
      </header>
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          {children}
        </motion.div>
      </main>
    </div>
  );
}