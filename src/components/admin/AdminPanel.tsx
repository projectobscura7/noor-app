'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Menu,
  LogOut,
  MoonStar,
  PanelLeftClose,
  PanelLeft,
  Users,
  Activity,
  Loader2,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { QueryClient, QueryClientProvider, QueryCache, MutationCache } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
import {
  Sheet,
  SheetContent,
  SheetTitle,
} from '@/components/ui/sheet';
import { useAdminStore } from '@/stores/useAdminStore';
import AdminLogin from './AdminLogin';
import AdminSidebar from './AdminSidebar';

const DashboardView = dynamic(() => import('./DashboardView'), { ssr: false });
const MediaLibraryView = dynamic(() => import('./MediaLibraryView'), { ssr: false });
const BooksView = dynamic(() => import('./BooksView'), { ssr: false });
const SettingsView = dynamic(() => import('./SettingsView'), { ssr: false });
const UsersView = dynamic(() => import('./UsersView'), { ssr: false });
const JobsView = dynamic(() => import('./JobsView'), { ssr: false });
const DhikrAdminView = dynamic(() => import('./DhikrAdminView'), { ssr: false });
const FeedbackView = dynamic(() => import('./FeedbackView'), { ssr: false });

// ── Dynamic admin section registry: add sections by adding entries here ──
const ADMIN_SECTIONS: Record<string, { title: string; component: React.ComponentType<any> | null; icon?: React.ReactNode }> = {
  dashboard: { title: 'Dashboard',   component: DashboardView },
  media:     { title: 'Media Library',  component: MediaLibraryView },
  books:     { title: 'Books',          component: BooksView },
  dhikr:     { title: 'Dhikr Library',   component: DhikrAdminView },
  users:     { title: 'Users',          component: UsersView, icon: <Users className="w-5 h-5" /> },
  feedback:  { title: 'Feedback Inbox', component: FeedbackView },
  jobs:      { title: 'Jobs',           component: JobsView, icon: <Activity className="w-5 h-5" /> },
  settings:  { title: 'Settings',       component: SettingsView },
  preview:   { title: 'Preview',        component: null },
};

interface AdminPanelProps {
  onBack: () => void;
}

const ADMIN_SESSION_EXPIRED = 'Admin session expired. Please sign in again.';

export default function AdminPanel({ onBack }: AdminPanelProps) {
  const { isAuthenticated, activeSection, logout, sidebarOpen, setSidebarOpen } =
    useAdminStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // The persisted auth flag can outlive the HttpOnly cookie (8h TTL or an
  // ADMIN_TOKEN_VERSION rotation). Verify it before rendering the dashboard.
  const [checkingSession, setCheckingSession] = useState(isAuthenticated);
  const [queryClient] = useState(() => {
    // A 401 anywhere means the signed admin token expired or was cleared.
    // Log out once so the panel returns to the login screen instead of
    // leaving every view silently empty.
    const onError = (error: unknown) => {
      if ((error as { status?: number })?.status === 401) {
        useAdminStore.getState().logout();
        toast.error(ADMIN_SESSION_EXPIRED);
      }
    };
    return new QueryClient({
      queryCache: new QueryCache({ onError }),
      mutationCache: new MutationCache({ onError }),
      defaultOptions: { queries: { retry: 1 } },
    });
  });

  useEffect(() => {
    if (!isAuthenticated) {
      setCheckingSession(false);
      return;
    }
    // Also covers a late persistence hydration or a fresh login.
    setCheckingSession(true);
    let cancelled = false;

    void (async () => {
      try {
        const res = await fetch('/api/admin/auth', {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        if (cancelled) return;
        if (res.status === 401) {
          logout();
          toast.error(ADMIN_SESSION_EXPIRED);
          return;
        }
        if (res.ok) {
          const data = (await res.json()) as { authenticated?: boolean };
          if (data.authenticated !== true) {
            logout();
            toast.error(ADMIN_SESSION_EXPIRED);
            return;
          }
        }
        // Other statuses are left to the data queries, which surface retries.
      } catch {
        // Offline: keep the panel; individual requests surface the failure.
      } finally {
        if (!cancelled) setCheckingSession(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, logout]);

  if (checkingSession) {
    return (
      <div
        role="status"
        className="min-h-screen safe-area-page flex items-center justify-center gap-2 bg-stone-50 dark:bg-stone-950"
      >
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
        <span className="text-sm text-stone-500">Checking admin session…</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AdminLogin />;
  }

  const renderSection = () => {
    const section = ADMIN_SECTIONS[activeSection];
    if (!section || !section.component) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-stone-400">
          <MoonStar className="w-16 h-16 mb-4 opacity-20" />
          <h3 className="text-lg font-medium text-stone-500">Site Preview</h3>
          <p className="text-sm mt-1 mb-6">Preview the public-facing site</p>
          <Button variant="outline" onClick={onBack}>
            Open Site
          </Button>
        </div>
      );
    }
    return <section.component />;
  };

  return (
    <QueryClientProvider client={queryClient}>
    <div className="h-[100dvh] safe-area-page flex bg-stone-50 dark:bg-stone-950 overflow-hidden">
      {/* Desktop Sidebar */}
      <AdminSidebar onBack={onBack} collapsed={!sidebarOpen} />

      {/* Mobile Sidebar Sheet */}
      <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <SheetContent side="left" className="p-0 w-60 bg-stone-900 border-stone-700">
          <SheetTitle className="sr-only">Admin Navigation</SheetTitle>
          <AdminSidebar
            onBack={() => {
              setMobileMenuOpen(false);
              onBack();
            }}
            collapsed={false}
            inline
            onMobileClose={() => setMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 shrink-0 bg-white dark:bg-stone-900 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between px-4">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden h-8 w-8"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Menu"
            >
              <Menu className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden lg:flex h-8 w-8 text-stone-500 hover:text-stone-700 dark:hover:text-stone-300"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              aria-label={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeft className="w-4 h-4" />
              )}
            </Button>
            <Separator orientation="vertical" className="h-5 hidden sm:block" />
            <h2 className="text-sm font-semibold text-stone-800 dark:text-stone-200 hidden sm:block">
              {ADMIN_SECTIONS[activeSection]?.title || 'Dashboard'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <Avatar className="h-8 w-8">
              <AvatarFallback className="bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-xs font-semibold">
                A
              </AvatarFallback>
            </Avatar>
            <Button
              variant="ghost"
              size="sm"
              onClick={logout}
              className="h-8 text-stone-500 dark:text-stone-400 hover:text-red-600 dark:hover:text-red-400 text-xs gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto">
          <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSection}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
              >
                {renderSection()}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
    </QueryClientProvider>
  );
}