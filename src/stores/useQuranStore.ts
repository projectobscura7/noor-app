import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ViewType, AppSettings, Bookmark, BookmarkCollection, SurahData } from '@/lib/quran-types';
import type { ActiveReadingPlan } from '@/data/reading-plans';
import { normalizeWordByWordLanguage } from '@/lib/word-by-word';

interface QuranState {
  // Navigation
  currentView: ViewType;
  setCurrentView: (view: ViewType) => void;
  
  // Reader state
  currentSurah: number;
  setCurrentSurah: (num: number) => void;
  currentSurahData: SurahData | null;
  translationData: SurahData | null;
  setCurrentSurahData: (data: SurahData | null) => void;
  setTranslationData: (data: SurahData | null) => void;
  /** Target ayah to reveal after the reader content has loaded. */
  pendingScrollAyah: { surah: number; ayah: number } | null;
  setPendingScrollAyah: (target: { surah: number; ayah: number } | null) => void;
  clearPendingScrollAyah: () => void;
  /** Clear per-surah data and playback; used on surah change and account reset. */
  resetPlayback: () => void;

  // Audio
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  currentPlayingAyah: number | null;
  setCurrentPlayingAyah: (ayah: number | null) => void;
  isAudioStopped: boolean;
  setIsAudioStopped: (stopped: boolean) => void;
  audioRepeatCounter: number;
  setAudioRepeatCounter: (count: number) => void;
  
  // Bookmarks
  bookmarks: Bookmark[];
  setBookmarks: (bookmarks: Bookmark[]) => void;
  addBookmark: (bookmark: Bookmark) => void;
  updateBookmark: (id: string, updates: Partial<Bookmark>) => void;
  removeBookmark: (id: string) => void;
  isBookmarked: (surah: number, ayah: number) => boolean;
  
  // Collections
  collections: BookmarkCollection[];
  setCollections: (collections: BookmarkCollection[]) => void;
  addCollection: (collection: BookmarkCollection) => void;
  removeCollection: (id: string) => void;
  updateCollection: (id: string, updates: Partial<BookmarkCollection>) => void;
  
  // Reading progress
  readVerses: string[]; // "surah:ayah" format
  setReadVerses: (verses: string[]) => void;
  markVerseRead: (surah: number, ayah: number) => void;
  isVerseRead: (surah: number, ayah: number) => boolean;
  
  // Last read
  lastReadSurah: number | null;
  lastReadAyah: number | null;
  setLastRead: (surah: number, ayah: number) => void;
  /** Clear device-local user data when a different account signs in. */
  resetUserData: () => void;
  
  // Settings
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  
  // Search
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  
  // Mobile sidebar
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;

  // Reading streak
  readDates: string[]; // ISO date strings 'YYYY-MM-DD'
  markTodayRead: () => void;
  getReadingStreak: () => number;
  getTotalReadingDays: () => number;

  // Daily verse log
  dailyVerseLog: Record<string, number>; // { "YYYY-MM-DD": count }

  // Daily Goal
  dailyGoal: number;
  setDailyGoal: (goal: number) => void;
  getTodayReadCount: () => number;
  getDailyGoalProgress: () => { read: number; goal: number; percent: number };

  // Reading plan (local-first; see src/data/reading-plans.ts)
  readingPlan: ActiveReadingPlan | null;
  startReadingPlan: (planDays: number) => void;
  completeReadingPlanDay: (day: number) => void;
  endReadingPlan: () => void;
  /** Replace the whole plan (account sync pull). */
  setReadingPlan: (plan: ActiveReadingPlan | null) => void;

  // Tafsir
  downloadedTafsir: string[];
  selectedTafsir: string | null;
  downloadTafsir: (id: string) => void;
  removeTafsir: (id: string) => void;
  setSelectedTafsir: (id: string) => void;

  // Translations
  downloadedTranslations: string[];
  toggleActiveTranslation: (id: string) => void;
  setActiveTranslations: (ids: string[]) => void;
}

const defaultSettings: AppSettings = {
  arabicFontSize: 28,
  translationFontSize: 16,
  selectedTranslations: ['en.sahih'],
  activeTranslations: ['en.sahih'],
  selectedReciter: 'ar.alafasy',
  showTranslations: true,
  showWordByWord: false,
  selectedWordByWordLang: 'en',
  autoScroll: false,
  readingMode: 'both',
  dailyGoal: 10,
  showTajweed: false,
  repeatMode: 'off',
  repeatCount: 3,
  audioRepeatMode: 'none',
  audioVolume: 80,
  playbackSpeed: 1,
  audioDelay: 0,
  audioRepeatCount: 3,
  // NOTE: dailyGoal is stored at root level, not in settings — see state.dailyGoal
};

export const useQuranStore = create<QuranState>()(
  persist(
    (set, get) => ({
      // Navigation
      currentView: 'surah-list',
      setCurrentView: (view) => set({ currentView: view }),
      
      // Reader
      currentSurah: 1,
      setCurrentSurah: (num) => {
        if (get().currentSurah === num) return;
        set({
          currentSurah: num,
          currentSurahData: null,
          translationData: null,
          isPlaying: false,
          currentPlayingAyah: null,
          isAudioStopped: false,
          audioRepeatCounter: 0,
          pendingScrollAyah: null,
        });
      },
      currentSurahData: null,
      translationData: null,
      setCurrentSurahData: (data) => set({ currentSurahData: data }),
      setTranslationData: (data) => set({ translationData: data }),
      pendingScrollAyah: null,
      setPendingScrollAyah: (target) => set({ pendingScrollAyah: target }),
      clearPendingScrollAyah: () => set({ pendingScrollAyah: null }),
      resetPlayback: () => set({
        currentSurahData: null,
        translationData: null,
        isPlaying: false,
        currentPlayingAyah: null,
        isAudioStopped: false,
        audioRepeatCounter: 0,
        pendingScrollAyah: null,
      }),
      
      // Audio
      isPlaying: false,
      setIsPlaying: (playing) => set({ isPlaying: playing }),
      currentPlayingAyah: null,
      setCurrentPlayingAyah: (ayah) => set({ currentPlayingAyah: ayah }),
      isAudioStopped: false,
      setIsAudioStopped: (stopped) => set({ isAudioStopped: stopped }),
      audioRepeatCounter: 0,
      setAudioRepeatCounter: (count) => set({ audioRepeatCounter: count }),
      
      // Bookmarks
      bookmarks: [],
      setBookmarks: (bookmarks) => set({ bookmarks }),
      addBookmark: (bookmark) => set((state) => ({
        bookmarks: [
          ...state.bookmarks,
          {
            ...bookmark,
            updatedAt: bookmark.updatedAt ?? new Date().toISOString(),
            dirty: true,
          },
        ],
      })),
      updateBookmark: (id, updates) => set((state) => ({
        bookmarks: state.bookmarks.map((b) =>
          b.id === id
            ? { ...b, ...updates, updatedAt: new Date().toISOString(), dirty: true }
            : b
        ),
      })),
      removeBookmark: (id) => set((state) => ({ bookmarks: state.bookmarks.filter(b => b.id !== id) })),
      isBookmarked: (surah, ayah) => get().bookmarks.some(b => b.surahNumber === surah && b.ayahNumber === ayah),
      
      // Collections
      collections: [],
      setCollections: (collections) => set({ collections }),
      addCollection: (collection) => set((state) => ({
        collections: [
          ...state.collections,
          {
            ...collection,
            updatedAt: collection.updatedAt ?? new Date().toISOString(),
            dirty: true,
          },
        ],
      })),
      removeCollection: (id) => set((state) => ({
        collections: state.collections.filter(c => c.id !== id),
        bookmarks: state.bookmarks.filter(b => b.collectionId !== id),
      })),
      updateCollection: (id, updates) => set((state) => ({
        collections: state.collections.map(c =>
          c.id === id
            ? { ...c, ...updates, updatedAt: new Date().toISOString(), dirty: true }
            : c
        ),
      })),
      
      // Progress
      readVerses: [],
      setReadVerses: (verses) => set({ readVerses: verses }),
      markVerseRead: (surah, ayah) => {
        const key = `${surah}:${ayah}`;
        const today = new Date().toISOString().split('T')[0];
        set((state) => {
          const existingLog = { ...state.dailyVerseLog };
          const currentCount = existingLog[today] || 0;
          existingLog[today] = currentCount + 1;
          return {
            readVerses: state.readVerses.includes(key) ? state.readVerses : [...state.readVerses, key],
            // Keep "continue reading" in step with the verse actually read.
            lastReadSurah: surah,
            lastReadAyah: ayah,
            dailyVerseLog: existingLog,
          };
        });
      },
      isVerseRead: (surah, ayah) => get().readVerses.includes(`${surah}:${ayah}`),
      
      // Last read
      lastReadSurah: null,
      lastReadAyah: null,
      setLastRead: (surah, ayah) => set({ lastReadSurah: surah, lastReadAyah: ayah }),
      resetUserData: () => set({
        bookmarks: [],
        collections: [],
        readVerses: [],
        readDates: [],
        dailyVerseLog: {},
        lastReadSurah: null,
        lastReadAyah: null,
        currentSurahData: null,
        translationData: null,
        isPlaying: false,
        currentPlayingAyah: null,
        isAudioStopped: false,
        audioRepeatCounter: 0,
        pendingScrollAyah: null,
        readingPlan: null,
      }),
      
      // Settings
      settings: defaultSettings,
      updateSettings: (partial) => set((state) => ({
        settings: { ...state.settings, ...partial },
      })),
      
      // Search
      searchQuery: '',
      setSearchQuery: (query) => set({ searchQuery: query }),
      
      // Sidebar
      sidebarOpen: false,
      setSidebarOpen: (open) => set({ sidebarOpen: open }),

      // Daily verse log
      dailyVerseLog: {},

      // Daily Goal
      dailyGoal: 10,
      setDailyGoal: (goal) => set({ dailyGoal: goal }),
      getTodayReadCount: () => {
        const today = new Date().toISOString().split('T')[0];
        return get().dailyVerseLog[today] || 0;
      },
      getDailyGoalProgress: () => {
        const read = get().getTodayReadCount();
        const goal = get().dailyGoal;
        return { read, goal, percent: Math.min(100, Math.round((read / goal) * 100)) };
      },

      // Reading plan
      readingPlan: null,
      startReadingPlan: (planDays) => {
        if (!Number.isInteger(planDays) || planDays < 1) return;
        const now = new Date().toISOString();
        set({
          readingPlan: {
            planDays,
            startedAt: now,
            updatedAt: now,
            completedDays: [],
          },
        });
      },
      completeReadingPlanDay: (day) => set((state) => {
        const plan = state.readingPlan;
        if (
          !plan ||
          plan.endedAt ||
          !Number.isInteger(day) ||
          day < 1 ||
          day > plan.planDays ||
          plan.completedDays.includes(day)
        ) {
          return {};
        }
        return {
          readingPlan: {
            ...plan,
            completedDays: [...plan.completedDays, day].sort((a, b) => a - b),
            updatedAt: new Date().toISOString(),
          },
        };
      }),
      endReadingPlan: () => set((state) => {
        const plan = state.readingPlan;
        if (!plan || plan.endedAt) return {};
        const now = new Date().toISOString();
        return {
          readingPlan: { ...plan, endedAt: now, updatedAt: now },
        };
      }),
      setReadingPlan: (plan) => set({ readingPlan: plan }),

      // Tafsir
      downloadedTafsir: [],
      selectedTafsir: null,
      downloadTafsir: (id) => set((state) => ({
        downloadedTafsir: state.downloadedTafsir.includes(id) ? state.downloadedTafsir : [...state.downloadedTafsir, id],
      })),
      removeTafsir: (id) => set((state) => ({
        downloadedTafsir: state.downloadedTafsir.filter(t => t !== id),
      })),
      setSelectedTafsir: (id) => set({ selectedTafsir: id }),

      // Translations
      downloadedTranslations: [],
      toggleActiveTranslation: (id) => set((state) => {
        const active = state.settings.activeTranslations || [];
        const isActive = active.includes(id);
        return {
          settings: {
            ...state.settings,
            activeTranslations: isActive
              ? active.filter(t => t !== id)
              : [...active, id],
          },
        };
      }),
      setActiveTranslations: (ids) => set((state) => ({
        settings: { ...state.settings, activeTranslations: ids },
      })),

      // Reading streak
      readDates: [],
      markTodayRead: () => {
        const today = new Date().toISOString().split('T')[0];
        set((state) => ({
          readDates: state.readDates.includes(today)
            ? state.readDates
            : [...state.readDates, today],
        }));
      },
      getReadingStreak: () => {
        const dates = get().readDates.sort().reverse();
        if (dates.length === 0) return 0;
        let streak = 0;
        const today = new Date();
        let started = false;
        for (let i = 0; i < 365; i++) {
          const checkDate = new Date(today);
          checkDate.setDate(checkDate.getDate() - i);
          const dateStr = checkDate.toISOString().split('T')[0];
          if (dates.includes(dateStr)) {
            streak++;
            started = true;
          } else if (started) {
            break;
          }
        }
        return streak;
      },
      getTotalReadingDays: () => get().readDates.length,
    }),
    {
      name: 'quran-app-storage',
      version: 3,
      migrate: (persisted: unknown, version: number) => {
        const p = persisted as Record<string, unknown>;
        // Version 0→1: migrate selectedTranslation (string) → selectedTranslations (string[])
        if (version < 1) {
          const settings = (p.settings || {}) as Record<string, unknown>;
          if (!Array.isArray(settings.selectedTranslations)) {
            const old = settings.selectedTranslation ?? settings.selectedTranslations ?? 'en.sahih';
            settings.selectedTranslations = Array.isArray(old) ? old : [String(old)];
            delete settings.selectedTranslation;
          }
        }
        // Version 1→2: fix wrong translation IDs that silently returned Arabic
        if (version < 2) {
          const settings = (p.settings || {}) as Record<string, unknown>;
          const translations = settings.selectedTranslations as string[] | undefined;
          if (Array.isArray(translations)) {
            const idMap: Record<string, string> = {
              'az.musavey': 'az.musayev',
              'ka.musavey': 'az.musayev', // Georgian didn't exist, redirect to Azerbaijani
              'ms.abdulbasit': 'ms.basmeih',
              'es.borque': 'es.bornez',
              'sv.berntson': 'sv.bernstrom',
            };
            settings.selectedTranslations = translations.map(id => idMap[id] ?? id);
          }
        }
        // Version 2→3: word-by-word now uses quran.com language codes; legacy
        // edition ids (and languages with no real word translation) map to a
        // supported code, English by default.
        if (version < 3) {
          const settings = (p.settings || {}) as Record<string, unknown>;
          settings.selectedWordByWordLang = normalizeWordByWordLanguage(
            settings.selectedWordByWordLang
          );
        }
        return persisted;
      },
      partialize: (state) => ({
        currentView: state.currentView,
        currentSurah: state.currentSurah,
        bookmarks: state.bookmarks,
        collections: state.collections,
        readVerses: state.readVerses,
        readDates: state.readDates,
        dailyVerseLog: state.dailyVerseLog,
        dailyGoal: state.dailyGoal,
        lastReadSurah: state.lastReadSurah,
        lastReadAyah: state.lastReadAyah,
        settings: state.settings,
        downloadedTafsir: state.downloadedTafsir,
        downloadedTranslations: state.downloadedTranslations,
        readingPlan: state.readingPlan,
      }),
    }
  )
);