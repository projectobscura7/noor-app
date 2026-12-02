'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, LogOut, Settings, MoonStar, ChevronDown, X } from 'lucide-react';
import { useSession, signOut } from 'next-auth/react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/request';
import { toast } from 'sonner';
import { purgeUserCaches } from '@/lib/cache-purge';

export default function UserMenu({ compact = false }: { compact?: boolean }) {
  const { data: session, status } = useSession();
  const locale = useLocale();
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    setIsOpen(false);
    // Purge cached user data BEFORE signOut: next-auth performs a full
    // window.location redirect, so cleanup after it would never run.
    await purgeUserCaches();
    await signOut({ callbackUrl: `/${locale}` });
    toast.success(tc('logout'));
  };

  const user = session?.user;
  const initials = user?.name
    ?.split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) ?? user?.email?.[0]?.toUpperCase() ?? 'U';

  if (status === 'loading') {
    return (
      <div className="h-8 w-8 md:h-9 md:w-9 rounded-full bg-muted animate-pulse" />
    );
  }

  if (!user) return null;

  if (compact) {
    return (
      <div className="relative" ref={menuRef}>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 md:h-9 md:w-9 rounded-full p-0"
          onClick={() => setIsOpen(!isOpen)}
          aria-label={t('userMenu')}
          aria-expanded={isOpen}
        >
          <Avatar className="h-8 w-8 md:h-9 md:w-9">
            <AvatarImage src={user.image ?? undefined} alt={user.name ?? 'User'} />
            <AvatarFallback className="bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              {initials}
            </AvatarFallback>
          </Avatar>
        </Button>
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.95 }}
              transition={{ duration: 0.15 }}
              className="absolute right-0 mt-2 w-48 md:w-56 bg-[#151210] border border-border rounded-xl shadow-xl overflow-hidden z-50"
            >
              <div className="p-3 border-b border-border">
                <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
                <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                {user.emailVerified && (
                  <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                    <MoonStar className="w-2.5 h-2.5" />
                    {t('emailVerified')}
                  </p>
                )}
              </div>
              <Separator className="mx-2 border-border" />
              <Link
                href={{ pathname: '/account' }}
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/60 rounded-lg transition-colors"
              >
                <User className="w-4 h-4" />
                {t('title')}
              </Link>
              <Link
                href={{ pathname: '/account', query: { tab: 'preferences' } }}
                onClick={() => setIsOpen(false)}
                className="flex items-center gap-2 px-3 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/60 rounded-lg transition-colors"
              >
                <Settings className="w-4 h-4" />
                {t('preferences')}
              </Link>
              <Separator className="mx-2 border-border" />
              <button
                onClick={handleSignOut}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
              >
                <LogOut className="w-4 h-4" />
                {tc('logout')}
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="relative" ref={menuRef}>
      <Button
        variant="ghost"
        className="h-8 md:h-9 gap-2"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={t('userMenu')}
        aria-expanded={isOpen}
      >
        <Avatar className="h-8 w-8">
          <AvatarImage src={user.image ?? undefined} alt={user.name ?? 'User'} />
          <AvatarFallback className="bg-emerald-500/10 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            {initials}
          </AvatarFallback>
        </Avatar>
        <span className="hidden sm:block text-sm font-medium text-foreground truncate max-w-[120px]">
          {user.name}
        </span>
        <ChevronDown className="w-4 h-4 text-muted-foreground hidden sm:block" />
      </Button>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-56 bg-[#151210] border border-border rounded-xl shadow-xl overflow-hidden z-50"
          >
            <div className="p-3 border-b border-border">
              <p className="text-sm font-medium text-foreground truncate">{user.name}</p>
              <p className="text-xs text-muted-foreground truncate">{user.email}</p>
              {user.emailVerified && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                  <MoonStar className="w-2.5 h-2.5" />
                  Email verified
                </p>
              )}
            </div>
            <Separator className="mx-2 border-border" />
            <Link
              href={{ pathname: '/account' }}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/60 rounded-lg transition-colors"
            >
              <User className="w-4 h-4" />
              {t('title')}
            </Link>
<Link
              href={{ pathname: '/account', query: { tab: 'security' } }}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/60 rounded-lg transition-colors"
            >
              <MoonStar className="w-4 h-4" />
              {t('security')}
            </Link>
            <Link
              href={{ pathname: '/account', query: { tab: 'preferences' } }}
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-foreground/80 hover:text-foreground hover:bg-accent/60 rounded-lg transition-colors"
            >
              <Settings className="w-4 h-4" />
              {t('preferences')}
            </Link>
            <Separator className="mx-2 border-border" />
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 dark:text-red-400 hover:text-red-700 dark:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {tc('logout')}
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}