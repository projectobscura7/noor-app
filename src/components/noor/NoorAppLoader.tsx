'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useTheme } from 'next-themes';
import dynamic from 'next/dynamic';
import { useSession } from 'next-auth/react';
import {
  Home, BookOpen, Moon, Star, Compass,
  Library, Sun, Menu, X, MoonStar, Settings as SettingsIcon,
  ArrowLeft, WifiOff, Globe,
} from 'lucide-react';
import LanguageSwitcher from '@/components/noor/LanguageSwitcher';
import { useOnlineStatus } from '@/lib/use-online-status';
import { useT, useLocaleInfo } from '@/lib/i18n';
import { Button } from '@/components/ui/button';
import { useNoorStore } from '@/stores/useNoorStore';

// ── Route-level code splitting: each section loads only when navigated to ──
const HomeSection = dynamic(() => import('@/components/noor/home-section').then(m => ({ default: m.HomeSection })), { ssr: false });
const PrayerSection = dynamic(() => import('@/components/noor/prayer-section').then(m => ({ default: m.PrayerSection })), { ssr: false });
const DhikrSection = dynamic(() => import('@/components/noor/dhikr-section').then(m => ({ default: m.DhikrSection })), { ssr: false });
const QiblaSection = dynamic(() => import('@/components/noor/qibla-section').then(m => ({ default: m.QiblaSection })), { ssr: false });
const BooksSection = dynamic(() => import('@/components/noor/books-section').then(m => ({ default: m.BooksSection })), { ssr: false });
const SettingsSection = dynamic(() => import('@/components/noor/settings-section').then(m => ({ default: m.SettingsSection })), { ssr: false });

// Quran views — each loaded only when the user navigates to that specific view
const SurahList = dynamic(() => import('@/components/quran/SurahList'), { ssr: false });
const JuzList = dynamic(() => import('@/components/quran/JuzList'), { ssr: false });
const ReaderView = dynamic(() => import('@/components/quran/ReaderView'), { ssr: false });
const AudioPlayer = dynamic(() => import('@/components/quran/AudioPlayer'), { ssr: false });
const SearchView = dynamic(() => import('@/components/quran/SearchView'), { ssr: false });
const BookmarksView = dynamic(() => import('@/components/quran/BookmarksView'), { ssr: false });
const CollectionsView = dynamic(() => import('@/components/quran/CollectionsView'), { ssr: false });
const StatisticsView = dynamic(() => import('@/components/quran/StatisticsView'), { ssr: false });
const MemorizationView = dynamic(() => import('@/components/quran/MemorizationView'), { ssr: false });
const TranslationsLibrary = dynamic(() => import('@/components/quran/TranslationsLibrary'), { ssr: false });
const DownloadCenter = dynamic(() => import('@/components/quran/DownloadCenter'), { ssr: false });
const SettingsPanel = dynamic(() => import('@/components/quran/SettingsPanel'), { ssr: false });
const DevToolsMenu = dynamic(() => import('@/components/quran/DevToolsMenu'), { ssr: false });
const CommandPalette = dynamic(() => import('@/components/quran/CommandPalette'), { ssr: false });

// Lazy-load the query client provider wrapper (tanstack/react-query is heavy)
const QueryClientProvider = dynamic(() =>
  import('@tanstack/react-query').then(m => ({ default: m.QueryClientProvider })),
  { ssr: false }
);

// Sonner toaster is only needed in Quran views
const SonnerToaster = dynamic(() => import('sonner').then(m => ({ default: m.Toaster })), { ssr: false });

// These are always needed for state access, keep eager
import { useQuranStore } from '@/stores/useQuranStore';

// ── Lazy-initialized QueryClient ──
let _quranQueryClient: import('@tanstack/react-query').QueryClient | null = null;
function getQuranQueryClient(): import('@tanstack/react-query').QueryClient {
  if (!_quranQueryClient) {
    const { QueryClient } = require('@tanstack/react-query');
    _quranQueryClient = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 1000 * 60 * 10, // 10 min stale time
          gcTime: 1000 * 60 * 30,    // 30 min garbage collection (keep surahs in memory)
          retry: 1,                   // single retry, fail fast
          refetchOnWindowFocus: false,
        },
      },
    });
  }
  return _quranQueryClient!;
}

// ── Loading fallback for split chunks ──
function SectionLoading() {
  return (
    <div className="flex items-center justify-center py-20">
      <div className="flex flex-col items-center gap-3">
        <MoonStar className="w-8 h-8 text-primary animate-pulse" />
        <p className="text-muted-foreground text-sm">Loading...</p>
      </div>
    </div>
  );
}

function QuranAppTab({ onNavigateToSettings }: { onNavigateToSettings: () => void }) {
  const { currentView, currentSurah, setCurrentView, setSidebarOpen } = useQuranStore();
  const queryClient = getQuranQueryClient();

  useEffect(() => {
    const handler = () => onNavigateToSettings();
    window.addEventListener('noorNavigateSettings', handler);
    return () => window.removeEventListener('noorNavigateSettings', handler);
  }, [onNavigateToSettings]);

  // ── Dynamic Quran view registry — add views without touching render logic ──
  const QURAN_VIEWS: Record<string, React.ComponentType> = {
    'surah-list': SurahList,
    'juz-list': JuzList,
    'reader': ReaderView,
    'search': SearchView,
    'bookmarks': BookmarksView,
    'collections': CollectionsView,
    'statistics': StatisticsView,
    'memorization': MemorizationView,
    'translations-library': TranslationsLibrary,
    'download-center': DownloadCenter,
    'settings': SettingsPanel,
  };

  const QuranViewComponent = QURAN_VIEWS[currentView] || SurahList;

  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex flex-col h-full min-h-0">
        <div className="flex-1 relative overflow-hidden min-h-0">
          <Suspense fallback={<SectionLoading />}>
            <QuranViewComponent />
          </Suspense>
        </div>
      </div>
      <CommandPalette />
      <DevToolsMenu />
      <SonnerToaster position="top-center" richColors />
    </QueryClientProvider>
  );
}

type Tab = 'home' | 'prayer' | 'quran' | 'dhikr' | 'qibla' | 'books';
type PrayerView = 'tracker' | 'calendar';

// ── Dynamic section registry — add/remove tabs by editing this map ──
const SECTION_REGISTRY: Record<Tab, { icon: React.ReactNode; labelKey: string; component: React.ComponentType<any> }> = {
  home:    { labelKey: 'nav.home',   icon: <Home className="w-5 h-5" />,       component: HomeSection },
  prayer:  { labelKey: 'nav.prayer', icon: <Moon className="w-5 h-5" />,      component: PrayerSection },
  quran:   { labelKey: 'nav.quran',  icon: <BookOpen className="w-5 h-5" />,  component: QuranAppTab },
  dhikr:   { labelKey: 'nav.dhikr',  icon: <Star className="w-5 h-5" />,      component: DhikrSection },
  qibla:   { labelKey: 'nav.qibla',  icon: <Compass className="w-5 h-5" />,   component: QiblaSection },
  books:   { labelKey: 'nav.books',  icon: <Library className="w-5 h-5" />,    component: BooksSection },
};

const TAB_ENTRIES = Object.entries(SECTION_REGISTRY) as [Tab, typeof SECTION_REGISTRY[Tab]][];

export default function NoorAppLoader({ onBackToWebsite }: { onBackToWebsite: () => void }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ?? null;

  const [activeTab, setActiveTab] = useState<Tab>('home');
  const [prayerView, setPrayerView] = useState<PrayerView>('tracker');
  const [showSettings, setShowSettings] = useState(false);
  const [settingsScrollTarget, setSettingsScrollTarget] = useState<string | null>(null);
  const { theme, setTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const isOnline = useOnlineStatus();
  const t = useT();
  const initRef = useRef(false);
  const setUserId = useNoorStore(s => s.setUserId);
  const clearUserId = useNoorStore(s => s.clearUserId);

  // Audio player visibility (must be before early return to satisfy Rules of Hooks)
  const { currentView: quranView, currentSurah, currentSurahData } = useQuranStore();
  const showAudioPlayer = quranView === 'reader';

  // Sync userId with store on session changes
  useEffect(() => {
    if (status === 'authenticated' && userId) {
      setUserId(userId);
    } else if (status === 'unauthenticated') {
      clearUserId();
    }
  }, [status, userId, setUserId, clearUserId]);

  useEffect(() => {
    if (!initRef.current) {
      initRef.current = true;
      requestAnimationFrame(() => setMounted(true));
    }
  }, []);

  const handleTabChange = useCallback((tab: Tab, view?: PrayerView) => {
    document.dispatchEvent(new Event('closeQuranOverlays'));
    // Reset Quran view to surah list unless user is actively reading
    if (tab === 'quran') {
      const quranState = useQuranStore.getState();
      if (quranState.currentView !== 'reader') {
        useQuranStore.getState().setCurrentView('surah-list');
      }
    }
    setActiveTab(tab);
    if (view) setPrayerView(view);
    setShowSettings(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openSettings = useCallback(() => {
    document.dispatchEvent(new Event('closeQuranOverlays'));
    setShowSettings(true);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closeSettings = useCallback(() => {
    setShowSettings(false);
    setSettingsScrollTarget(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToLocationSettings = useCallback(() => {
    setSettingsScrollTarget('location');
    setShowSettings(true);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <MoonStar className="w-10 h-10 text-primary animate-pulse" />
          <p className="text-muted-foreground text-sm">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  const currentView = showSettings ? 'settings' : activeTab;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Navbar */}
      <header className="sticky top-0 z-50 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            {showSettings && (
              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg shrink-0" onClick={closeSettings} aria-label="Back">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            )}
            <button onClick={() => handleTabChange('home')} className="flex items-center gap-2.5 hover:opacity-80 transition-opacity min-w-0 shrink-0" aria-label="Go to home">
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shrink-0 shadow-sm">
                <MoonStar className="w-5 h-5 text-primary-foreground" />
              </div>
              <div className="text-left leading-none min-w-0">
                <span className="text-lg font-bold tracking-tight text-primary block">Noor</span>
                <span className="text-[10px] text-muted-foreground font-normal block truncate">{t('nav.islamicCompanion')}</span>
              </div>
            </button>
          </div>

          {/* Desktop Tabs */}
          <nav className="hidden md:flex items-center gap-1">
            {TAB_ENTRIES.map(([id, entry]) => (
              <button
                key={id}
                onClick={() => handleTabChange(id)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-1.5
                  ${!showSettings && activeTab === id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
              >
                {entry.icon}
                {t(entry.labelKey)}
              </button>
            ))}
            <button
              onClick={showSettings ? closeSettings : openSettings}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 flex items-center gap-1.5
                ${showSettings ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              <SettingsIcon className="w-4 h-4" />
              {t('nav.settings')}
            </button>
          </nav>

          <div className="flex items-center gap-1.5">
            <LanguageSwitcher compact />
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg hidden md:flex items-center justify-center" onClick={onBackToWebsite} aria-label={t('nav.backToWebsite')} title={t('nav.backToWebsite')}>
              <Globe className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" className={`h-8 w-8 rounded-lg md:hidden ${showSettings ? 'bg-primary/10 text-primary' : ''}`} onClick={showSettings ? closeSettings : openSettings} aria-label="Settings">
              <SettingsIcon className="w-4 h-4" />
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="Menu">
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </Button>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="md:hidden border-t border-border overflow-hidden">
              <div className="px-4 py-2 flex flex-col gap-0.5">
                {TAB_ENTRIES.map(([id, entry]) => (
                  <button key={id} onClick={() => handleTabChange(id)} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                    ${!showSettings && activeTab === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
                    {entry.icon}
                    {t(entry.labelKey)}
                  </button>
                ))}
                <button onClick={openSettings} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
                  ${showSettings ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>
                  <SettingsIcon className="w-5 h-5" />
                  {t('nav.settings')}
                </button>
                <button onClick={onBackToWebsite} className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-muted-foreground hover:bg-muted">
                  <Globe className="w-5 h-5" />
                  {t('nav.website')}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Offline Banner */}
      <AnimatePresence>
        {!isOnline && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="bg-amber-500/10 border-b border-amber-500/20 overflow-hidden">
            <div className="max-w-5xl mx-auto px-4 py-2 flex items-center justify-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">You&apos;re offline — using saved data</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl mx-auto w-full px-4 py-4 pb-24 md:pb-8">
        <AnimatePresence mode="wait">
          <motion.div key={currentView} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: 'easeOut' }}>
            <Suspense fallback={<SectionLoading />}>
              {showSettings ? (
                <SettingsSection scrollTarget={settingsScrollTarget} isOnline={isOnline} />
              ) : (
                (() => {
                  const entry = SECTION_REGISTRY[activeTab];
                  const Comp = entry.component;
                  // Pass tab-specific props
                  if (activeTab === 'home') return <Comp onNavigate={handleTabChange} onNavigateToLocationSettings={navigateToLocationSettings} />;
                  if (activeTab === 'prayer') return <Comp initialView={prayerView} onViewChange={setPrayerView} />;
                  if (activeTab === 'quran') return <Comp onNavigateToSettings={() => setShowSettings(true)} />;
                  return <Comp />;
                })()
              )}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Audio Player — fixed above tab bar, only in Quran reader */}
      {showAudioPlayer && (
        <div className="fixed bottom-16 md:bottom-0 left-0 right-0 z-[45]">
          <AudioPlayer key={currentSurah} />
        </div>
      )}

      {/* Bottom Tab Bar - Mobile */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-background/90 backdrop-blur-xl border-t border-border safe-area-bottom">
        <div className="flex items-center justify-around h-16 px-1">
          {TAB_ENTRIES.map(([id, entry]) => (
            <button
              key={id}
              onClick={() => handleTabChange(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1 px-2 rounded-lg min-w-[56px] transition-all duration-200
                ${!showSettings && activeTab === id ? 'text-primary' : 'text-muted-foreground'}`}
              aria-label={t(entry.labelKey)}
            >
              <div className={`transition-transform duration-200 ${!showSettings && activeTab === id ? 'scale-110' : ''}`}>
                {entry.icon}
              </div>
              <span className={`text-[10px] font-medium transition-all duration-200 ${!showSettings && activeTab === id ? 'font-semibold' : ''}`}>
                {t(entry.labelKey)}
              </span>
              {!showSettings && activeTab === id && (
                <motion.div layoutId="activeTab" className="absolute -bottom-[1px] left-1/2 -translate-x-1/2 w-8 h-0.5 bg-primary rounded-full" />
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}