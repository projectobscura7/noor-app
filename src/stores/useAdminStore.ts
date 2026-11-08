import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface AdminLoginResult {
  ok: boolean;
  error?: string;
}

interface AdminState {
  isAuthenticated: boolean;
  sidebarOpen: boolean;
  activeSection: string;
  login: (password: string) => Promise<AdminLoginResult>;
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

      login: async (password: string): Promise<AdminLoginResult> => {
        try {
          const res = await fetch('/api/admin/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password }),
          });

          // Surface the real failure reason instead of always claiming the
          // password is wrong (429 rate limit, 500, network).
          if (res.status === 429) {
            return { ok: false, error: 'Too many attempts. Please try again later.' };
          }
          if (res.status === 401) {
            return { ok: false, error: 'Invalid password. Please try again.' };
          }
          if (!res.ok) {
            return { ok: false, error: 'Admin sign-in is unavailable right now. Please try again.' };
          }

          const data = (await res.json()) as { success?: boolean; token?: string };
          if (data.success && data.token) {
            localStorage.setItem('noor-admin-token', data.token);
            set({ isAuthenticated: true });
            return { ok: true };
          }
          return { ok: false, error: 'Invalid password. Please try again.' };
        } catch {
          return { ok: false, error: 'Network error. Check your connection and try again.' };
        }
      },

      logout: () => {
        try {
          localStorage.removeItem('noor-admin-token');
        } catch {
          // Storage can be unavailable in private mode; state still resets.
        }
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