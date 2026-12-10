import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type NoorViewType = 'home' | 'quran' | 'dhikr' | 'qibla' | 'calendar' | 'ebooks' | 'zakat' | 'more';

interface NoorState {
  // Navigation
  currentView: NoorViewType;
  setCurrentView: (view: NoorViewType) => void;
  previousView: NoorViewType | null;
  setPreviousView: (view: NoorViewType | null) => void;
  /** Which settings section to scroll to when the settings view opens. */
  settingsScrollTarget: 'location' | null;
  /** Navigate to the global settings view (optionally focusing a section). */
  openSettings: (target?: 'location' | null) => void;

  // Location (legacy: the live app uses SettingsProvider/app-settings)
  latitude: number | null;
  longitude: number | null;
  locationName: string;
  setLatitude: (lat: number | null) => void;
  setLongitude: (lon: number | null) => void;
  setLocationName: (name: string) => void;

  // Method (calculation method for prayer times)
  calculationMethod: number;
  setCalculationMethod: (method: number) => void;

  // User
  userId: string | null;
  setUserId: (id: string | null) => void;
  clearUserId: () => void;
}

export const useNoorStore = create<NoorState>()(
  persist(
    (set, get) => ({
      // Navigation
      currentView: 'home',
      setCurrentView: (view) =>
        set((s) => ({
          previousView: s.currentView,
          currentView: view,
          settingsScrollTarget: view === 'more' ? s.settingsScrollTarget : null,
        })),
      previousView: null,
      setPreviousView: (view) => set({ previousView: view }),
      settingsScrollTarget: null,
      openSettings: (target = null) =>
        set((s) => ({
          previousView: s.currentView,
          currentView: 'more',
          settingsScrollTarget: target,
        })),

      // Location (legacy: live screens read SettingsProvider/app-settings)
      latitude: null,
      longitude: null,
      locationName: '',
      setLatitude: (lat) => set({ latitude: lat }),
      setLongitude: (lon) => set({ longitude: lon }),
      setLocationName: (name) => set({ locationName: name }),

      // Method
      calculationMethod: 3, // Muslim World League
      setCalculationMethod: (method) => set({ calculationMethod: method }),

      // User
      userId: null,
      setUserId: (id) => set({ userId: id }),
      clearUserId: () => set({ userId: null }),
    }),
    {
      name: 'noor-app-storage',
      version: 2,
      partialize: (state) => ({
        calculationMethod: state.calculationMethod,
        userId: state.userId,
      }),
    }
  )
);