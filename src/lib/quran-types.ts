export interface SurahInfo {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: 'Meccan' | 'Medinan';
}

export interface JuzInfo {
  number: number;
  surahNumbers: number[];
  ayahStart: { surah: number; ayah: number };
  ayahEnd: { surah: number; ayah: number };
}

export interface Verse {
  number: number;
  numberInSurah: number;
  juz: number;
  manzil: number;
  page: number;
  ruku: number;
  hizbQuarter: number;
  sajda: boolean | { id: number; recommended: boolean; obligatory: boolean };
  text: string;
}

export interface EditionVerse extends Verse {
  edition: Edition;
}

export interface Edition {
  identifier: string;
  language: string;
  name: string;
  englishName: string;
  format: string;
  type: string;
  direction: string;
}

export interface SurahData {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: 'Meccan' | 'Medinan';
  ayahs: EditionVerse[];
}

export interface SearchMatch {
  number: number;
  name: string;
  englishName: string;
  numberOfAyahs: number;
  ayahs: {
    numberInSurah: number;
    text: string;
    number: number;
  }[];
  matchCount: number;
}

export interface Bookmark {
    id: string;
    surahNumber: number;
    ayahNumber: number;
    collectionId?: string;
    note?: string;
    createdAt: string;
    /** Last local/server edit; drives newest-wins note conflicts. */
    updatedAt?: string;
    /** Set by local edits, cleared after a successful upload. */
    dirty?: boolean;
  }

export interface BookmarkCollection {
    id: string;
    name: string;
    description?: string;
    color?: string;
    createdAt: string;
    updatedAt?: string;
    dirty?: boolean;
}

export interface ReadingProgress {
  surahNumber: number;
  ayahNumber: number;
  readAt: string;
}

export interface Reciter {
  id: string;
  name: string;
  nameArabic: string;
  style: string;
  quality?: 64 | 128;
  /** everyayah.com folder code (per-ayah files) */
  folder?: string;
  /** Full URL template for per-surah reciters. Use {surah} placeholder (zero-padded). */
  surahUrl?: string;
}

export interface AppSettings {
  arabicFontSize: number;
  translationFontSize: number;
  selectedTranslations: string[];
  activeTranslations: string[];
  selectedReciter: string;
  showTranslations: boolean;
  showWordByWord: boolean;
  selectedWordByWordLang: string;
  autoScroll: boolean;
  readingMode: 'mushaf' | 'translation' | 'both' | 'classic';
  dailyGoal: number;
  showTajweed: boolean;
  repeatMode: 'off' | 'each' | 'range';
  repeatCount: number;
  audioRepeatMode: 'none' | 'one' | 'all' | 'range';
  audioVolume: number;
  playbackSpeed: number;
  audioDelay: number;
  audioRepeatCount: number;
}

export type ViewType = 'surah-list' | 'juz-list' | 'reader' | 'search' | 'bookmarks' | 'settings' | 'collections' |
'statistics' | 'memorization' | 'study-plan' | 'translations-library' | 'download-center';

// Tajweed rule identifiers (from quran-tajweed edition)
export interface TajweedRule {
  id: string;
  label: string;
  labelAr: string;
  color: string;
  description: string;
}

export const TAJWEED_RULES: Record<string, TajweedRule> = {
  p1: { id: 'p1', label: 'Ghunna', labelAr: 'غُنَّة', color: '#5B9BD5', description: 'Nasal sound – hold for 2 counts' },
  p2: { id: 'p2', label: 'Ikhfa Shafawi', labelAr: 'إخفاء شفوي', color: '#C27BA0', description: 'Labial hiding – pronounce with light nasal' },
  p3: { id: 'p3', label: 'Iqlab', labelAr: 'إقلاب', color: '#E06666', description: 'Conversion – noon changes to meem with ghunna' },
  p4: { id: 'p4', label: 'Idgham Ghunna', labelAr: 'إدغام بغنة', color: '#93C47D', description: 'Merging with nasal sound – 2 counts' },
  p5: { id: 'p5', label: 'Idgham', labelAr: 'إدغام', color: '#6D9EEB', description: 'Full merging – no ghunna' },
  p6: { id: 'p6', label: 'Idgham Shafawi', labelAr: 'إدغام شفوي', color: '#F6B26B', description: 'Labial merging – meem sakinah with meem' },
  p7: { id: 'p7', label: 'Ikhfa', labelAr: 'إخفاء', color: '#FFD966', description: 'Hiding – between izhar and idgham' },
  p8: { id: 'p8', label: 'Madd Tabii', labelAr: 'مد طبيعي', color: '#A64D79', description: 'Natural prolongation – 2 counts' },
  p9: { id: 'p9', label: 'Madd Jaiz', labelAr: 'مد جائز', color: '#8E7CC3', description: 'Permissible prolongation – 2-4-5 counts' },
  p10: { id: 'p10', label: 'Madd Wajib', labelAr: 'مد واجب', color: '#E69138', description: 'Required prolongation – 4-5 counts' },
  p11: { id: 'p11', label: 'Qalqalah', labelAr: 'قلقلة', color: '#76A5AF', description: 'Vibration – slight bounce on qalqalah letters' },
  p12: { id: 'p12', label: 'Madd Lazim', labelAr: 'مد لازم', color: '#CC4125', description: 'Obligatory prolongation – 6 counts' },
};

export const TAJWEED_RULE_LIST = Object.values(TAJWEED_RULES);