'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { motion } from 'framer-motion';
import GalaxyBackgroundClient from '@/app/(auth)/GalaxyBackgroundClient';
import UserMenu from '@/components/auth/UserMenu';
import Link from 'next/link';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.push('/login?callbackUrl=/account');
    }
  }, [status, router]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#030208] flex items-center justify-center">
        <GalaxyBackgroundClient />
        <div className="relative z-10 flex items-center justify-center">
          <div className="w-8 h-8 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return null;
  }

  return (
    // `dark` is scoped on purpose: the app shell (account/admin) is a
    // dark-designed surface. Without it, shadcn theme tokens (CardTitle,
    // Label, Input, …) resolve to LIGHT values when the site theme is light
    // and render dark text on this hardcoded dark background — invisible.
    <div className="dark min-h-screen bg-[#030208] text-white relative overflow-hidden">
      <GalaxyBackgroundClient />
      <header className="relative z-20 border-b border-white/10 bg-[#030208]/60 backdrop-blur-2xl sticky top-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/account" className="flex items-center gap-2.5" aria-label="Noor home">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-white">
                <path d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z" fill="currentColor" />
              </svg>
            </div>
            <span className="text-base font-bold tracking-tight">
              <span className="bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">Noor</span>
            </span>
          </Link>
          <nav className="flex items-center gap-4">
            <Link href="/account?tab=profile" className="text-sm text-white/60 hover:text-white transition-colors">Profile</Link>
            <Link href="/account?tab=preferences" className="text-sm text-white/60 hover:text-white transition-colors">Preferences</Link>
            <Link href="/account?tab=security" className="text-sm text-white/60 hover:text-white transition-colors">Security</Link>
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