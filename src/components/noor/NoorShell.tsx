'use client';

import { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Star, BookOpen, Hand, Compass, ChevronLeft, Settings, X, Moon, Sun, Globe,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from 'next-themes';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { useQuranStore } from '@/stores/useQuranStore';
import PrayerHome from '@/components/noor/PrayerHome';
import TasbeehCounter from '@/components/noor/TasbeehCounter';
import QiblaDirection from '@/components/noor/QiblaDirection';
import QuranApp from '@/components/quran/QuranApp';
import { Toaster } from 'sonner';
import { Card } from '@/components/ui/card';
import { useT, useLocaleInfo } from '@/lib/i18n';
import LanguageSwitcher from '@/components/noor/LanguageSwitcher';

const navKeys: { id: NoorViewType; labelKey: string; icon: typeof Star }[] = [
  { id: 'home', labelKey: 'nav.home', icon: Star },
  { id: 'quran', labelKey: 'nav.quran', icon: BookOpen },
  { id: 'tasbeeh', labelKey: 'nav.dhikr', icon: Hand },
  { id: 'qibla', labelKey: 'nav.qibla', icon: Compass },
  { id: 'more', labelKey: 'nav.settings', icon: Settings },
];

const moreKeys: { id: NoorViewType; labelKey: string; descKey: string; icon: typeof Star }[] = [
  { id: 'quran', labelKey: 'nav.quran', descKey: 'quran.theNobleQuran', icon: BookOpen },
  { id: 'tasbeeh', labelKey: 'nav.dhikr', descKey: 'dhikr.subtitle', icon: Hand },
  { id: 'qibla', labelKey: 'nav.qibla', descKey: 'qibla.subtitle', icon: Compass },
];

export default function NoorShell() {
  const { currentView, setCurrentView } = useNoorStore();
  const { setCurrentView: setQuranView } = useQuranStore();
  const { setTheme, resolvedTheme } = useTheme();
  const [showMore, setShowMore] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [themeMounted, setThemeMounted] = useState(false);
  useEffect(() => { setThemeMounted(true); }, []);
  const isDark = themeMounted && resolvedTheme === 'dark';
  const t = useT();
  const localeInfo = useLocaleInfo();

  const mainNavItems = useMemo(() =>
    navKeys.map((item) => ({ ...item, label: t(item.labelKey) })),
    [localeInfo.code],
  );

  const moreItems = useMemo(() =>
    moreKeys.map((item) => ({ ...item, label: t(item.labelKey), description: t(item.descKey) })),
    [localeInfo.code],
  );

  const handleNav = (view: NoorViewType) => {
    if (view === 'quran') {
      setQuranView('surah-list');
    }
    setCurrentView(view);
    setShowMore(false);
  };

  const handleBackToNoor = () => {
    setCurrentView('home');
    setQuranView('surah-list');
  };

  // When in Quran, render full-screen Quran app with a back button
  if (currentView === 'quran') {
    return (
      <div className="h-[100dvh] flex flex-col bg-background text-foreground overflow-hidden">
        {/* Quran Back Bar */}
        <div className="h-11 border-b border-border/50 bg-card/95 backdrop-blur-sm flex items-center px-3 gap-2 shrink-0 z-50">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={handleBackToNoor}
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
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={() => setTheme(isDark ? 'light' : 'dark')}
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
      case 'tasbeeh': return <TasbeehCounter />;
      case 'qibla': return <QiblaDirection />;
      case 'more': return null; // handled by more menu
      default: return <PrayerHome />;
    }
  };

  return (
    <div className="h-[100dvh] flex flex-col lg:flex-row bg-background text-foreground overflow-hidden">

      {/* ═══════════ DESKTOP SIDEBAR ═══════════ */}
      <aside
        className={`hidden lg:flex flex-col bg-card border-r border-border/50 transition-all duration-300 shrink-0 ${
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
            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted/60"
            onClick={() => setDesktopSidebarOpen(!desktopSidebarOpen)}
          >
            <ChevronLeft className={`h-4 w-4 transition-transform ${desktopSidebarOpen ? '' : 'rotate-180'}`} />
          </Button>
        </div>

        {/* Nav Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {mainNavItems.map((item) => {
            if (item.id === 'more' && desktopSidebarOpen) {
              return (
                <div key={item.id}>
                  <button
                    onClick={() => {}}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-muted-foreground/50 cursor-default"
                  >
                    <div className="w-8 h-8 flex items-center justify-center">
                      <div className="w-px h-4 bg-border" />
                    </div>
                  </button>
                  {/* Language switcher in sidebar */}
                  <LanguageSwitcher />
                  {/* Theme toggle in sidebar */}
                  <button
                    onClick={() => setTheme(isDark ? 'light' : 'dark')}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg group-hover:bg-muted/80 flex items-center justify-center">
                      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                    </div>
                    <p className="text-sm font-medium">{isDark ? 'Light Mode' : 'Dark Mode'}</p>
                  </button>
                </div>
              );
            }
            const isActive = currentView === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl transition-all duration-200 group ${
                  desktopSidebarOpen ? 'px-3 py-2.5' : 'px-0 py-2.5 justify-center'
                } ${
                  isActive
                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400 shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
                title={!desktopSidebarOpen ? item.label : undefined}
              >
                <div className={`shrink-0 flex items-center justify-center rounded-lg transition-colors ${
                  isActive ? 'bg-amber-100 dark:bg-amber-900/50' : 'group-hover:bg-muted/80'
                } ${desktopSidebarOpen ? 'w-8 h-8' : 'w-10 h-10'}`}>
                  <Icon className={`${desktopSidebarOpen ? 'h-4 w-4' : 'h-5 w-5'} ${isActive ? 'text-amber-600 dark:text-amber-400' : ''}`} strokeWidth={isActive ? 2.2 : 1.8} />
                </div>
                {desktopSidebarOpen && (
                  <div className="flex-1 min-w-0 text-left">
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

        {/* ═══════════ MOBILE MORE MENU ═══════════ */}
        <AnimatePresence>
          {showMore && (
            <>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden"
                onClick={() => setShowMore(false)}
              />
              <motion.div
                initial={{ opacity: 0, y: 20, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 20, scale: 0.95 }}
                transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                className="fixed bottom-16 left-2 right-2 sm:left-auto sm:right-4 sm:w-80 z-50 bg-card rounded-2xl shadow-2xl border border-border/50 overflow-hidden lg:hidden max-h-[70vh] overflow-y-auto"
              >
                <div className="p-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2 mb-2">
                    {t('nav.settings')}
                  </p>
                  <div className="space-y-0.5">
                    {moreItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-muted/60 transition-colors text-left group"
                          onClick={() => handleNav(item.id)}
                        >
                          <div className="w-9 h-9 rounded-xl bg-muted/60 group-hover:bg-amber-50 dark:group-hover:bg-amber-950/30 flex items-center justify-center transition-colors">
                            <Icon className="h-4 w-4 text-muted-foreground group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">{item.label}</p>
                            <p className="text-[10px] text-muted-foreground">{item.description}</p>
                          </div>
                        </button>
                      );
                    })}
                    {/* Language switcher in mobile more menu */}
                    <LanguageSwitcher compact />
                    {/* Theme toggle */}
                    <button
                      className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-muted/60 transition-colors text-left group"
                      onClick={() => setTheme(isDark ? 'light' : 'dark')}
                    >
                      <div className="w-9 h-9 rounded-xl bg-muted/60 group-hover:bg-amber-50 dark:group-hover:bg-amber-950/30 flex items-center justify-center transition-colors">
                        {isDark ? <Sun className="h-4 w-4 text-muted-foreground group-hover:text-amber-600 transition-colors" /> : <Moon className="h-4 w-4 text-muted-foreground group-hover:text-amber-600 transition-colors" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{isDark ? 'Light Mode' : 'Dark Mode'}</p>
                        <p className="text-[10px] text-muted-foreground">Switch appearance</p>
                      </div>
                    </button>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* ═══════════ MOBILE BOTTOM NAV ═══════════ */}
        <nav className="sticky bottom-0 z-30 bg-card/95 backdrop-blur-md border-t border-border/50 safe-area-bottom lg:hidden">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center px-1 py-1">
              {mainNavItems.map((item) => {
                const isActive = currentView === item.id;
                const Icon = item.icon;

                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    className={`flex-1 flex-col gap-0.5 h-auto py-2 px-1 rounded-xl relative transition-all duration-200 ${
                      isActive
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => {
                      if (item.id === 'more') {
                        setShowMore(!showMore);
                      } else {
                        handleNav(item.id);
                      }
                    }}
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
                    <span className="text-[10px] font-medium">{item.label}</span>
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