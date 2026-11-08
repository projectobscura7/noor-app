'use client';

import { motion } from 'framer-motion';
import {
  LayoutDashboard,
  FileText,
  Image,
  BookOpen,
  Settings,
  Eye,
  ArrowLeft,
  MoonStar,
  X,
  Users,
  Activity,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAdminStore } from '@/stores/useAdminStore';
import { cn } from '@/lib/utils';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'content', label: 'Content', icon: FileText },
  { id: 'media', label: 'Media', icon: Image },
  { id: 'books', label: 'Books', icon: BookOpen },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'jobs', label: 'Jobs', icon: Activity },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'preview', label: 'Preview', icon: Eye },
];

interface AdminSidebarProps {
  onBack: () => void;
  collapsed?: boolean;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export default function AdminSidebar({ onBack, collapsed, mobileOpen, onMobileClose }: AdminSidebarProps) {
  const activeSection = useAdminStore((s) => s.activeSection);
  const setActiveSection = useAdminStore((s) => s.setActiveSection);

  const handleNav = (id: string) => {
    setActiveSection(id);
    onMobileClose?.();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className={cn(
        'flex items-center border-b border-stone-700/50 px-4 h-16 shrink-0',
        collapsed ? 'justify-center' : 'gap-3'
      )}>
        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shrink-0">
          <MoonStar className="w-4 h-4 text-white" />
        </div>
        {!collapsed && (
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-sm font-semibold text-white tracking-tight whitespace-nowrap"
          >
            Noor Admin
          </motion.span>
        )}
        {mobileOpen && (
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto h-8 w-8 text-stone-400 hover:text-white hover:bg-stone-700/50"
            onClick={onMobileClose}
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={cn(
                'w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200',
                collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5',
                isActive
                  ? 'bg-emerald-600/20 text-emerald-400'
                  : 'text-stone-400 hover:text-white hover:bg-stone-800/50'
              )}
              title={collapsed ? item.label : undefined}
            >
              <Icon className={cn('w-5 h-5 shrink-0', isActive && 'text-emerald-400')} />
              {!collapsed && (
                <span className="whitespace-nowrap">{item.label}</span>
              )}
              {isActive && !collapsed && (
                <motion.div
                  layoutId="admin-active-tab"
                  className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-400"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="border-t border-stone-700/50 p-3">
        <button
          onClick={onBack}
          className={cn(
            'w-full flex items-center gap-3 rounded-lg text-sm text-stone-400 hover:text-white hover:bg-stone-800/50 transition-all duration-200',
            collapsed ? 'justify-center px-2 py-2.5' : 'px-3 py-2.5'
          )}
          title={collapsed ? 'Back to Site' : undefined}
        >
          <ArrowLeft className="w-5 h-5 shrink-0" />
          {!collapsed && <span>Back to Site</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:flex flex-col bg-stone-900 shrink-0 transition-all duration-300',
          collapsed ? 'w-[68px]' : 'w-60'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <>
          <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onMobileClose} />
          <motion.aside
            initial={{ x: -280 }}
            animate={{ x: 0 }}
            exit={{ x: -280 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed left-0 top-0 bottom-0 z-50 w-60 bg-stone-900 lg:hidden"
          >
            {sidebarContent}
          </motion.aside>
        </>
      )}
    </>
  );
}