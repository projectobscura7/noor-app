'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BookOpen, Search, Bookmark, Settings, Library,
  FolderOpen, BarChart3, Brain, ChevronLeft, Languages, Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from 'next-themes';
import { useQuranStore } from '@/stores/useQuranStore';
import { useT } from '@/lib/i18n';
// The default view stays eager so opening the Quran never waits on a chunk.
import SurahList from '@/components/quran/SurahList';
import type { ViewType } from '@/lib/quran-types';

function ViewLoading() {
  return (
    <div className="flex h-full min-h-[240px] items-center justify-center">
      <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
    </div>
  );
}

// One chunk per view: the reader/player/download center are heavy and only
// needed when the user actually opens them. The previous eager import graph
// put all 15 views in the first /quran chunk.
const JuzList = dynamic(() => import('@/components/quran/JuzList'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const ReaderView = dynamic(() => import('@/components/quran/ReaderView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const AudioPlayer = dynamic(() => import('@/components/quran/AudioPlayer'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const SearchView = dynamic(() => import('@/components/quran/SearchView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const BookmarksView = dynamic(() => import('@/components/quran/BookmarksView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const CollectionsView = dynamic(() => import('@/components/quran/CollectionsView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const StatisticsView = dynamic(() => import('@/components/quran/StatisticsView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const MemorizationView = dynamic(() => import('@/components/quran/MemorizationView'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const TranslationsLibrary = dynamic(
  () => import('@/components/quran/TranslationsLibrary'),
  { ssr: false, loading: () => <ViewLoading /> }
);
const SettingsPanel = dynamic(() => import('@/components/quran/SettingsPanel'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const DownloadCenter = dynamic(() => import('@/components/quran/DownloadCenter'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const OnboardingScreen = dynamic(() => import('@/components/quran/OnboardingScreen'), {
  ssr: false,
  loading: () => <ViewLoading />,
});
const CommandPalette = dynamic(() => import('@/components/quran/CommandPalette'), {
  ssr: false,
  loading: () => null,
});
const DevToolsMenu = dynamic(() => import('@/components/quran/DevToolsMenu'), {
  ssr: false,
  loading: () => null,
});

const mainNavItems: { id: ViewType; labelKey: string; icon: typeof BookOpen }[] = [
  { id: 'surah-list', labelKey: 'quran.navSurahs', icon: BookOpen },
  { id: 'search', labelKey: 'quran.navSearch', icon: Search },
  { id: 'reader', labelKey: 'quran.navRead', icon: Library },
  { id: 'bookmarks', labelKey: 'quran.navSaved', icon: Bookmark },
  { id: 'settings', labelKey: 'quran.navMore', icon: Settings },
];

const allNavItems: { id: ViewType; labelKey: string; icon: typeof BookOpen; descriptionKey: string }[] = [
  { id: 'surah-list', labelKey: 'quran.navSurahs', icon: BookOpen, descriptionKey: 'quran.navDescSurahs' },
  { id: 'search', labelKey: 'quran.navSearch', icon: Search, descriptionKey: 'quran.navDescSearch' },
  { id: 'reader', labelKey: 'quran.navRead', icon: Library, descriptionKey: 'quran.navDescRead' },
  { id: 'bookmarks', labelKey: 'quran.bookmarks', icon: Bookmark, descriptionKey: 'quran.navDescBookmarks' },
  { id: 'juz-list', labelKey: 'quran.navJuz', icon: Library, descriptionKey: 'quran.navDescJuz' },
  { id: 'memorization', labelKey: 'quran.navMemorize', icon: Brain, descriptionKey: 'quran.navDescMemorize' },
  { id: 'collections', labelKey: 'quran.navCollections', icon: FolderOpen, descriptionKey: 'quran.navDescCollections' },
  { id: 'translations-library', labelKey: 'quran.navTranslations', icon: Languages, descriptionKey: 'quran.navDescTranslations' },
  { id: 'statistics', labelKey: 'quran.navStatistics', icon: BarChart3, descriptionKey: 'quran.navDescStatistics' },
];

export default function QuranApp() {
  const { currentView, setCurrentView, setSidebarOpen, bookmarks, currentSurah } = useQuranStore();
  const { resolvedTheme } = useTheme();
  const t = useT();
  const [showMore, setShowMore] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);

  const handleNav = (view: ViewType) => {
    setCurrentView(view);
    setSidebarOpen(false);
    setShowMore(false);
  };

  const renderView = () => {
    switch (currentView) {
      case 'surah-list': return <SurahList />;
      case 'juz-list': return <JuzList />;
      case 'reader': return <ReaderView />;
      case 'search': return <SearchView />;
      case 'bookmarks': return <BookmarksView />;
      case 'collections': return <CollectionsView />;
      case 'statistics': return <StatisticsView />;
      case 'memorization': return <MemorizationView />;
      case 'translations-library': return <TranslationsLibrary />;
      case 'settings': return <SettingsPanel />;
      case 'download-center': return <DownloadCenter />;
      default: return <SurahList />;
    }
  };

  const isMainNav = (view: ViewType) => mainNavItems.some(n => n.id === view);

  return (
    <div className="h-full flex flex-col lg:flex-row bg-background text-foreground overflow-hidden">
      {/* Onboarding Screen */}
      <AnimatePresence>
        {showOnboarding && (
          <OnboardingScreen onComplete={() => setShowOnboarding(false)} />
        )}
      </AnimatePresence>

      {/* Command Palette */}
      <CommandPalette />

      {/* ═══════════ DESKTOP SIDEBAR ═══════════ */}
      <aside
        className={`hidden lg:flex flex-col bg-card border-e border-border/50 transition-all duration-300 shrink-0 ${
          desktopSidebarOpen ? 'w-64' : 'w-[72px]'
        }`}
      >
        {/* Logo / Brand */}
        <div className="px-3 py-4 border-b border-border/30 flex items-center justify-between gap-2">
          {desktopSidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-white shadow-md shadow-emerald-200/30 dark:shadow-emerald-900/30 shrink-0">
                <BookOpen className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold font-arabic text-foreground leading-snug truncate" dir="rtl">القرآن</h2>
                <p className="text-[10px] text-muted-foreground leading-tight truncate">{t('quran.theNobleQuran')}</p>
              </div>
            </motion.div>
          )}
          {!desktopSidebarOpen && (
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-white shadow-md mx-auto shrink-0">
              <BookOpen className="h-5 w-5" />
            </div>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-foreground hover:bg-muted/60 shrink-0"
            onClick={() => setDesktopSidebarOpen(!desktopSidebarOpen)}
            aria-label={
              desktopSidebarOpen ? t('a11y.collapseSidebar') : t('a11y.expandSidebar')
            }
            aria-expanded={desktopSidebarOpen}
          >
            <ChevronLeft className={`h-4 w-4 transition-transform ${desktopSidebarOpen ? '' : 'rotate-180'}`} />
          </Button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-0.5">
          {allNavItems.map((item) => {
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
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-muted-foreground hover:bg-muted/50 hover:text-foreground'
                }`}
                title={!desktopSidebarOpen ? t(item.labelKey) : undefined}
                aria-label={!desktopSidebarOpen ? t(item.labelKey) : undefined}
              >
                <div
                  className={`shrink-0 flex items-center justify-center rounded-lg transition-colors ${
                    isActive
                      ? 'bg-emerald-100 dark:bg-emerald-900/50'
                      : 'group-hover:bg-muted/80'
                  } ${desktopSidebarOpen ? 'w-8 h-8' : 'w-10 h-10'}`}
                >
                  <Icon
                    className={`${desktopSidebarOpen ? 'h-4 w-4' : 'h-5 w-5'} ${
                      isActive ? 'text-emerald-600 dark:text-emerald-400' : ''
                    }`}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />
                </div>
                {desktopSidebarOpen && (
                  <div className="flex-1 min-w-0 text-start">
                    <p className="text-sm font-medium truncate">{t(item.labelKey)}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{t(item.descriptionKey)}</p>
                  </div>
                )}
                {desktopSidebarOpen && item.id === 'bookmarks' && bookmarks.length > 0 && (
                  <span className="min-w-[20px] h-5 rounded-full bg-emerald-600 text-[10px] text-white flex items-center justify-center font-bold px-1.5">
                    {bookmarks.length > 99 ? '99+' : bookmarks.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer */}
        {desktopSidebarOpen && (
          <div className="p-3 border-t border-border/30">
            <div className="flex items-center gap-2 px-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-[10px] text-muted-foreground">Quran v3.0</span>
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

        {/* Audio Player */}
        {currentView === 'reader' && <AudioPlayer />}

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
                className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4rem)] start-2 end-2 sm:start-auto sm:end-4 sm:w-80 z-50 bg-card rounded-2xl shadow-2xl border border-border/50 overflow-hidden lg:hidden"
              >
                <div className="p-3">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2 mb-2">{t('quran.moreOptions')}</p>
                  <div className="space-y-0.5">
                    {allNavItems
                      .filter((item) => !mainNavItems.some((n) => n.id === item.id))
                      .map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-muted/60 transition-colors text-start group"
                            onClick={() => handleNav(item.id)}
                          >
                            <div className="w-9 h-9 rounded-xl bg-muted/60 group-hover:bg-emerald-50 dark:group-hover:bg-emerald-950/30 flex items-center justify-center transition-colors">
                              <Icon className="h-4 w-4 text-muted-foreground group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium">{t(item.labelKey)}</p>
                              <p className="text-[10px] text-muted-foreground">{t(item.descriptionKey)}</p>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* ═══════════ MOBILE BOTTOM NAV ═══════════ */}
        <nav className="quran-bottom-nav sticky bottom-0 z-30 bg-card/95 backdrop-blur-md border-t border-border/50 safe-area-bottom lg:hidden">
          <div className="max-w-3xl mx-auto">
            <div className="flex items-center px-1 py-1">
              {mainNavItems.map((item) => {
                const isActive = currentView === item.id;
                const Icon = item.icon;
                const showBadge = item.id === 'bookmarks' && bookmarks.length > 0;

                return (
                  <Button
                    key={item.id}
                    variant="ghost"
                    aria-label={t(item.labelKey)}
                    className={`flex-1 flex-col gap-0.5 h-auto py-2 px-1 rounded-xl relative transition-all duration-200 ${
                      isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                    onClick={() => {
                      if (item.id === 'bookmarks') {
                        handleNav('bookmarks');
                      } else if (item.id === 'settings') {
                        setShowMore(!showMore);
                      } else {
                        handleNav(item.id);
                      }
                    }}
                  >
                    {isActive && (
                      <motion.div
                        layoutId="navIndicator"
                        className="absolute inset-x-1.5 -top-0.5 h-0.5 bg-emerald-600 dark:bg-emerald-400 rounded-full"
                      />
                    )}
                    <div className="relative">
                      <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.8} />
                      {showBadge && (
                        <span className="absolute -top-1.5 -right-2 w-4 h-4 rounded-full bg-emerald-600 text-[8px] text-white flex items-center justify-center font-bold">
                          {bookmarks.length > 9 ? '9+' : bookmarks.length}
                        </span>
                      )}
                    </div>
                    <span className="bottom-nav-label text-[10px] font-medium">{t(item.labelKey)}</span>
                  </Button>
                );
              })}
            </div>
          </div>
        </nav>
      </div>

      <DevToolsMenu />
    </div>
  );
}