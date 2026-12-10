'use client';

import { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Star, BookOpen, Hand, Compass, ChevronLeft, Settings, Moon, Sun, Loader2, CalendarDays, Library, Calculator,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from 'next-themes';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { useQuranStore } from '@/stores/useQuranStore';
import { APP_NAV_ITEMS } from '@/lib/app-navigation';
// Shell views are split into their own chunks: every /prayer-times, /qibla
// and /calendar visit previously paid for all four statically.
const PrayerHome = dynamic(() => import('@/components/noor/PrayerHome'), {
  ssr: false,
  loading: () => <ShellViewLoading />,
});
const DhikrView = dynamic(() => import('@/components/noor/DhikrView'), {
  ssr: false,
  loading: () => <ShellViewLoading />,
});
const QiblaDirection = dynamic(() => import('@/components/noor/QiblaDirection'), {
  ssr: false,
  loading: () => <ShellViewLoading />,
});
const CalendarView = dynamic(() => import('@/components/noor/calendar-view'), {
  ssr: false,
  loading: () => <ShellViewLoading />,
});
const ZakatView = dynamic(() => import('@/components/noor/ZakatView'), {
  ssr: false,
  loading: () => <ShellViewLoading />,
});
import { Toaster } from 'sonner';
import { useOnlineStatus } from '@/hooks/use-online-status';
import { useT } from '@/lib/i18n';
import LanguageSwitcher from '@/components/noor/LanguageSwitcher';

// The Quran feature graph (reader, search, tafsir, downloads, pdf.js) is heavy.
// Load it only when the user opens the Quran view so /prayer-times, /qibla,
// /calendar and the marketing routes do not pay for it on first load.
const QuranApp = dynamic(
  () => import('@/components/quran/QuranApp'),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    ),
  }
);

// The ebook library (search, filters, PDF/content readers, notes) is heavy and
// only mounts on /ebooks.
const BooksSection = dynamic(
  () =>
    import('@/components/noor/books-section').then((m) => ({
      default: m.BooksSection,
    })),
  { ssr: false, loading: () => <SettingsLoading /> }
);

const SettingsSection = dynamic(
  () =>
    import('@/components/noor/settings-section').then((m) => ({
      default: m.SettingsSection,
    })),
  { ssr: false, loading: () => <SettingsLoading /> }
);

function ShellViewLoading() {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

function SettingsLoading() {
  return (
    <div className="flex min-h-[240px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

// Icons stay in the render layer; the ordered item list lives in
// src/lib/app-navigation.ts so routes, deep links and nav cannot drift apart.
const NAV_ICONS: Record<NoorViewType, typeof Star> = {
  home: Star,
  quran: BookOpen,
  dhikr: Hand,
  qibla: Compass,
  calendar: CalendarDays,
  ebooks: Library,
  zakat: Calculator,
  more: Settings,
};

export default function NoorShell() {
  const { currentView, setCurrentView, settingsScrollTarget, openSettings } = useNoorStore();
  const { setCurrentView: setQuranView } = useQuranStore();
  const { setTheme, resolvedTheme } = useTheme();
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [themeMounted, setThemeMounted] = useState(false);
  useEffect(() => { setThemeMounted(true); }, []);
  const isDark = themeMounted && resolvedTheme === 'dark';
  const isOnline = useOnlineStatus();
  const t = useT();

  // Recomputed on render: `t` is bound to the lazily loaded dictionary, so a
  // memo keyed only on the locale code would keep the English fallback labels
  // after the chunk for the persisted locale arrives.
  const mainNavItems = APP_NAV_ITEMS.map((item) => ({
    ...item,
    label: t(item.labelKey),
    icon: NAV_ICONS[item.id],
  }));

  const isViewActive = (id: NoorViewType) => currentView === id;

  const handleNav = (view: NoorViewType) => {
    if (view === 'more') {
      openSettings(null);
      return;
    }
    if (view === 'quran') {
      setQuranView('surah-list');
    }
    setCurrentView(view);
  };

  const handleBackToNoor = () => {
    setCurrentView('home');
    setQuranView('surah-list');
  };

  // The Quran settings panel and dev-tools menu dispatch this event to open
  // the app-level settings screen. Registered before the Quran early return so
  // it also works while the Quran app is mounted.
  useEffect(() => {
    const handler = () => openSettings(null);
    window.addEventListener('noorNavigateSettings', handler);
    return () => window.removeEventListener('noorNavigateSettings', handler);
  }, [openSettings]);

  // When in Quran, render full-screen Quran app with a back button
  if (currentView === 'quran') {
    return (
      <div
        className="h-[100dvh] safe-area-shell flex flex-col bg-background text-foreground overflow-hidden"
        data-noor-ready={themeMounted ? 'true' : undefined}
      >
        {/* Quran Back Bar */}
        <div className="h-11 border-b border-border/50 bg-card/95 backdrop-blur-sm flex items-center px-3 gap-2 shrink-0 z-50">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground touch-target"
            onClick={handleBackToNoor}
            aria-label={t('common.back')}
          >
            <ChevronLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-2 flex-1">
            <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center">
              <Star className="h-3.5 w-3.5 text-white" />
            </div>
            <span className="text-xs font-medium text-muted-foreground">Noor</span>
            <span className="text-xs text-muted-foreground/50">/</span>
            <span className="text-xs font-semibold text-foreground">{t('nav.quran')}</span>
          </div>
          {/* Language switcher (compact) in header */}
          <LanguageSwitcher compact />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground touch-target"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
            aria-label={t('settings.theme')}
            aria-pressed={isDark}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
        {/* Quran App */}
        <div className="flex-1 min-h-0">
          <QuranApp />
        </div>
        <Toaster position="top-center" richColors />
      </div>
    );
  }

  const renderView = () => {
    switch (currentView) {
      case 'home': return <PrayerHome />;
      case 'dhikr': return <DhikrView />;
      case 'qibla': return <QiblaDirection />;
      case 'calendar': return <CalendarView />;
      case 'zakat': return <ZakatView />;
      case 'ebooks': return <BooksSection />;
      case 'more':
        return (
          <div className="h-full overflow-y-auto reader-scroll">
            <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-10 sm:px-6 lg:max-w-4xl">
              <SettingsSection scrollTarget={settingsScrollTarget} isOnline={isOnline} />
            </div>
          </div>
        );
      default: return <PrayerHome />;
    }
  };

  return (
    <div
      className="h-[100dvh] safe-area-shell flex flex-col lg:flex-row bg-background text-foreground overflow-hidden"
      data-noor-ready={themeMounted ? 'true' : undefined}
    >

      {/* ═══════════ DESKTOP SIDEBAR ═══════════ */}
      <aside
        className={`hidden lg:flex flex-col bg-card border-e border-border/50 transition-all duration-300 shrink-0 ${
          desktopSidebarOpen ? 'w-64' : 'w-[72px]'
        }`}
      >
        {/* Brand */}
        <div className="px-4 py-5 border-b border-border/30 flex items-center justify-between">
          {desktopSidebarOpen && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md shadow-amber-200/30 dark:shadow-amber-900/30">
                <Star className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-foreground leading-tight">نور</h2>
                <p className="text-[10px] text-muted-foreground">Noor · {t('nav.islamicCompanion')}</p>
              </div>
            </motion.div>
          )}
          {!desktopSidebarOpen && (
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md mx-auto">
              <Star className="h-4.5 w-4.5" />
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted/60 touch-target"
            onClick={() => setDesktopSidebarOpen(!desktopSidebarOpen)}
            aria-label={
              desktopSidebarOpen ? t('a11y.collapseSidebar') : t('a11y.expandSidebar')
            }
            aria-expanded={desktopSidebarOpen}
          >
            <ChevronLeft className={`h-4 w-4 transition-transform ${desktopSidebarOpen ? '' : 'rotate-180'}`} />
          </Button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {mainNavItems.map((item) => {
            const isActive = isViewActive(item.id);
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full flex items-center gap-3 rounded-xl transition-all duration-200 group ${
                  desktopSidebarOpen ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center'
                } ${
                  isActive
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
                title={!desktopSidebarOpen ? item.label : undefined}
                aria-label={!desktopSidebarOpen ? item.label : undefined}
              >
                <div className={`shrink-0 flex items-center justify-center rounded-lg transition-colors ${
                  isActive ? 'bg-amber-100 dark:bg-amber-900/50' : 'group-hover:bg-muted/80'
                } ${desktopSidebarOpen ? 'w-8 h-8' : 'w-10 h-10'}`}>
                  <Icon className={`${desktopSidebarOpen ? 'h-4 w-4' : 'h-5 w-5'} ${isActive ? 'text-amber-600 dark:text-amber-400' : ''}`} strokeWidth={isActive ? 2.2 : 1.8} />
                </div>
                {desktopSidebarOpen && (
                  <div className="flex-1 min-w-0 text-start">
                    <p className="text-sm font-medium truncate">{item.label}</p>
                  </div>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        {desktopSidebarOpen && (
          <div className="p-3 border-t border-border/30">
            <div className="flex items-center gap-2 px-2">
              <div className="w-2 h-2 rounded-full bg-amber-500" />
              <span className="text-[10px] text-muted-foreground">Noor v1.0 · {t('settings.madeWith')}</span>
            </div>
          </div>
        )}
      </aside>

      {/* ═══════════ MAIN AREA ═══════════ */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
        <main className="flex-1 relative overflow-hidden min-h-0">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentView}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.15 }}
              className="absolute inset-0"
              style={{ touchAction: 'pan-y' }}
            >
              {renderView()}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* ═══════════ MOBILE BOTTOM NAV ═══════════ */}
        <nav className="noor-bottom-nav sticky bottom-0 z-30 bg-card/95 backdrop-blur-md border-t border-border/50 safe-area-bottom lg:hidden">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center px-1 py-1">
              {mainNavItems.map((item) => {
                const isActive = isViewActive(item.id);
                const Icon = item.icon;

                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={item.label}
                    className={`flex-1 min-w-0 shrink flex-col gap-0.5 h-auto py-2 px-1 rounded-xl relative transition-all duration-200 ${
                      isActive
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => handleNav(item.id)}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="noorNavIndicator"
                        className="absolute inset-x-1.5 -top-0.5 h-0.5 bg-amber-500 dark:bg-amber-400 rounded-full"
                      />
                    )}
                    <div className="relative">
                      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
                    </div>
                    <span className="bottom-nav-label w-full min-w-0 truncate text-[10px] font-medium">{item.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      <Toaster position="top-center" richColors />
    </div>
  );
}