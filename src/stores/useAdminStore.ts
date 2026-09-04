import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface AdminState {
  isAuthenticated: boolean;
  sidebarOpen: boolean;
  activeSection: string;
  login: (password: string) => Promise<boolean>;
  logout: () => void;
  setSidebarOpen: (open: boolean) => void;
  setActiveSection: (section: string) => void;
}

const ADMIN_TOKEN = process.env.NEXT_PUBLIC_ADMIN_TOKEN || 'noor-admin-token';

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      isAuthenticated: false,
      sidebarOpen: true,
      activeSection: 'dashboard',

      login: async (password: string) => {
        // Try server-side authentication first
        try {
          const res = await fetch('/api/admin/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password }),
          });
          const data = await res.json();
          if (data.success && data.token) {
            localStorage.setItem('noor-admin-token', data.token);
            set({ isAuthenticated: true });
            return true;
          }
        } catch {
          // Fallback: server unavailable — reject login
        }
        return false;
      },

      logout: () => {
        localStorage.removeItem('noor-admin-token');
        set({ isAuthenticated: false });
      },

      setSidebarOpen: (open: boolean) => set({ sidebarOpen: open }),
      setActiveSection: (section: string) => set({ activeSection: section }),
    }),
    {
      name: 'noor-admin-auth',
      version: 1,
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        sidebarOpen: state.sidebarOpen,
        activeSection: state.activeSection,
      }),
    }
  )
);

export { ADMIN_TOKEN };