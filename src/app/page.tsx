'use client';

import { useState, useEffect, useCallback, Component, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MoonStar, AlertTriangle, RefreshCw } from 'lucide-react';
import dynamic from 'next/dynamic';
import { SettingsProvider } from '@/lib/app-settings';
import LandingPage from '@/components/landing/LandingPage';
import { Button } from '@/components/ui/button';

// Error boundary for dynamic import failures
class DynamicImportErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; fallback?: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="min-h-screen flex items-center justify-center bg-background">
          <div className="flex flex-col items-center gap-3 text-center px-4">
            <AlertTriangle className="w-10 h-10 text-amber-500" />
            <p className="text-muted-foreground text-sm">Failed to load page. Please check your connection.</p>
            <Button variant="outline" size="sm" onClick={() => { this.setState({ hasError: false }); window.location.reload(); }}>
              <RefreshCw className="w-4 h-4 mr-2" /> Retry
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Lazy-load heavy views — only compiled when user navigates to them
const NoorApp = dynamic(
  () => import('@/components/noor/NoorAppLoader'),
  { loading: () => <AppLoadingScreen />, ssr: false }
);

const AdminPanel = dynamic(
  () => import('@/components/admin/AdminPanel'),
  { loading: () => <AppLoadingScreen />, ssr: false }
);

const SetupExportView = dynamic(
  () => import('@/components/setup/SetupExportView'),
  { loading: () => <AppLoadingScreen />, ssr: false }
);

function AppLoadingScreen() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3">
        <MoonStar className="w-10 h-10 text-primary animate-pulse" />
        <p className="text-muted-foreground text-sm">Loading Noor...</p>
      </div>
    </div>
  );
}

type AppView = 'website' | 'app' | 'admin' | 'setup';

export default function Page() {
  const [view, setView] = useState<AppView>('website');
  const [mounted, setMounted] = useState(false);

  // Hash-based routing for deep linking
  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'app') setView('app');
      else if (hash === 'admin') setView('admin');
      else if (hash === 'setup') setView('setup');
      else setView('website');
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  // Scroll to top on view change
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const navigateToApp = useCallback(() => {
    window.location.hash = '#app';
    setView('app');
  }, []);

  const navigateToWebsite = useCallback(() => {
    window.location.hash = '';
    setView('website');
  }, []);

  const navigateToAdmin = useCallback(() => {
    window.location.hash = '#admin';
    setView('admin');
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0C0A09]">
        <div className="flex flex-col items-center gap-3">
          <MoonStar className="w-10 h-10 text-emerald-500 animate-pulse" />
          <p className="text-white/50 text-sm">Loading Noor...</p>
        </div>
      </div>
    );
  }

  return (
    <SettingsProvider>
      <AnimatePresence mode="wait">
        {view === 'website' && (
          <motion.div
            key="website"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <LandingPage onOpenApp={navigateToApp} />
          </motion.div>
        )}
        {view === 'app' && (
          <motion.div
            key="app"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <DynamicImportErrorBoundary>
              <NoorApp onBackToWebsite={navigateToWebsite} />
            </DynamicImportErrorBoundary>
          </motion.div>
        )}
        {view === 'admin' && (
          <motion.div
            key="admin"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <DynamicImportErrorBoundary>
              <AdminPanel onBack={navigateToWebsite} />
            </DynamicImportErrorBoundary>
          </motion.div>
        )}
        {view === 'setup' && (
          <motion.div
            key="setup"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <DynamicImportErrorBoundary>
              <SetupExportView />
            </DynamicImportErrorBoundary>
          </motion.div>
        )}
      </AnimatePresence>
    </SettingsProvider>
  );
}