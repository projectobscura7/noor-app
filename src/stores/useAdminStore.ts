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
            credentials: 'same-origin',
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

          const data = (await res.json()) as { success?: boolean };
          if (data.success) {
            // The server sets an HttpOnly session cookie; nothing is stored
            // in localStorage. Remove any token persisted by older builds.
            try {
              localStorage.removeItem('noor-admin-token');
            } catch {
              /* storage may be unavailable */
            }
            set({ isAuthenticated: true });
            return { ok: true };
          }
          return { ok: false, error: 'Invalid password. Please try again.' };
        } catch {
          return { ok: false, error: 'Network error. Check your connection and try again.' };
        }
      },

      logout: () => {
        // Clear the server-side cookie; fire-and-forget so the UI can reset
        // immediately even if the network is unavailable.
        void fetch('/api/admin/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
        }).catch(() => undefined);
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