import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type NoorViewType = 'home' | 'quran' | 'tasbeeh' | 'qibla' | 'calendar' | 'ebooks' | 'more';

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

  // Tasbeeh
  tasbeehCount: number;
  tasbeehTarget: number;
  tasbeehDhikr: string;
  incrementTasbeeh: () => void;
  resetTasbeeh: () => void;
  setTasbeehTarget: (target: number) => void;
  setTasbeehDhikr: (dhikr: string) => void;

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

      // Tasbeeh
      tasbeehCount: 0,
      tasbeehTarget: 33,
      tasbeehDhikr: 'سُبْحَانَ اللَّهِ',
      incrementTasbeeh: () => set((s) => {
        const newCount = s.tasbeehCount + 1;
        if (newCount >= s.tasbeehTarget) {
          return { tasbeehCount: 0 };
        }
        return { tasbeehCount: newCount };
      }),
      resetTasbeeh: () => set({ tasbeehCount: 0 }),
      setTasbeehTarget: (target) => set({ tasbeehTarget: target, tasbeehCount: 0 }),
      setTasbeehDhikr: (dhikr) => set({ tasbeehDhikr: dhikr, tasbeehCount: 0 }),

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
        tasbeehCount: state.tasbeehCount,
        tasbeehTarget: state.tasbeehTarget,
        tasbeehDhikr: state.tasbeehDhikr,
        calculationMethod: state.calculationMethod,
        userId: state.userId,
      }),
    }
  )
);