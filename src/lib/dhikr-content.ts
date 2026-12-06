import type { DhikrLanguage, DhikrType } from '@/lib/dhikr-config';

export interface DhikrCollectionRef {
  id: string;
  name: string;
}

/** Shape returned by the public library API and rendered by the app. */
export interface DhikrLibraryItem {
  id: string;
  type: DhikrType;
  title: string;
  description: string | null;
  language: DhikrLanguage;
  arabic: string | null;
  transliteration: string | null;
  translation: string | null;
  source: string | null;
  body: string | null;
  mediaUrl: string | null;
  featured: boolean;
  collections: DhikrCollectionRef[];
}

export interface DhikrCollectionSummary {
  id: string;
  name: string;
  itemCount: number;
}

/**
 * Dhikr is entirely admin-managed. There is no bundled fallback catalogue:
 * when the database is unavailable the API returns 503 and the UI shows its
 * normal error/empty state.
 */
export interface DhikrLibraryResponse {
  audio: DhikrLibraryItem[];
  video: DhikrLibraryItem[];
  text: DhikrLibraryItem[];
  featured: DhikrLibraryItem[];
  collections: DhikrCollectionSummary[];
  source: 'database';
}
