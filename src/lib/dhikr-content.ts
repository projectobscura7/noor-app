import {
  DHIKR_LANGUAGES,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import { buildDhikrSearchText, normalizeDhikrSearch } from '@/lib/dhikr-search';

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

export interface DhikrLibraryResponse {
  audio: DhikrLibraryItem[];
  video: DhikrLibraryItem[];
  text: DhikrLibraryItem[];
  featured: DhikrLibraryItem[];
  collections: DhikrCollectionSummary[];
  source: 'database' | 'fallback';
}

export type SeedDhikrItem = Omit<DhikrLibraryItem, 'featured' | 'collections'> & {
  seedKey: string;
};

/** Strip storage-only fields before a row leaves the public API. */
export function toPublicDhikrItem(item: DhikrLibraryItem): DhikrLibraryItem {
  return {
    id: item.id,
    type: item.type,
    title: item.title,
    description: item.description,
    language: item.language,
    arabic: item.arabic,
    transliteration: item.transliteration,
    translation: item.translation,
    source: item.source,
    body: item.body,
    mediaUrl: item.mediaUrl,
    featured: item.featured,
    collections: item.collections,
  };
}

/**
 * The seven existing adhkar recordings are the only built-in content. They
 * seed the database in the migration and serve as an audio-only fallback when
 * no database is available. Admin-created content is the normal runtime path;
 * no UI renders this array directly.
 */
export const SEED_DHIKR_ITEMS: readonly SeedDhikrItem[] = [
  {
    id: 'dhikr_seed_subhanallah',
    seedKey: 'subhanallah',
    type: 'audio',
    title: 'SubhanAllah',
    description: null,
    language: 'ar',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    translation: 'Glory be to Allah',
    source: 'Sahih Muslim 596–597',
    body: null,
    mediaUrl: '/audio/dhikr/subhanallah.mp3',
  },
  {
    id: 'dhikr_seed_alhamdulillah',
    seedKey: 'alhamdulillah',
    type: 'audio',
    title: 'Alhamdulillah',
    description: null,
    language: 'ar',
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    transliteration: "Alhamdulillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur",
    translation: 'All praise is for Allah who gave us life after death, and to Him is the return',
    source: 'Sahih al-Bukhari 6314',
    body: null,
    mediaUrl: '/audio/dhikr/alhamdulillah.mp3',
  },
  {
    id: 'dhikr_seed_allahuakbar',
    seedKey: 'allahuakbar',
    type: 'audio',
    title: 'Allahu Akbar',
    description: null,
    language: 'ar',
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar',
    translation: 'Allah is the Greatest',
    source: 'Sahih Muslim 596–597',
    body: null,
    mediaUrl: '/audio/dhikr/allahuakbar.mp3',
  },
  {
    id: 'dhikr_seed_lailahaillallah',
    seedKey: 'lailahaillallah',
    type: 'audio',
    title: 'La ilaha illallah',
    description: null,
    language: 'ar',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ',
    transliteration: 'La ilaha illallah',
    translation: 'There is no god but Allah',
    source: "Jami' at-Tirmidhi 3383",
    body: null,
    mediaUrl: '/audio/dhikr/lailahaillallah.mp3',
  },
  {
    id: 'dhikr_seed_astaghfirullah',
    seedKey: 'astaghfirullah',
    type: 'audio',
    title: 'Astaghfirullah',
    description: null,
    language: 'ar',
    arabic: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    transliteration: 'Astaghfirullah wa atubu ilayh',
    translation: "I seek Allah's forgiveness and turn to Him in repentance",
    source: 'Sahih Muslim 2702',
    body: null,
    mediaUrl: '/audio/dhikr/astaghfirullah.mp3',
  },
  {
    id: 'dhikr_seed_lahawla',
    seedKey: 'lahawla',
    type: 'audio',
    title: 'La hawla wa la quwwata illa billah',
    description: null,
    language: 'ar',
    arabic: 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    transliteration: "Bismillah, tawakkaltu 'ala Allah, wa la hawla wa la quwwata illa billah",
    translation: 'In the name of Allah, I place my trust in Allah; there is no power except with Allah',
    source: 'Sunan Abu Dawud 5095',
    body: null,
    mediaUrl: '/audio/dhikr/lahawla.mp3',
  },
  {
    id: 'dhikr_seed_subhanallahiwabihamdihi',
    seedKey: 'subhanallahiwabihamdihi',
    type: 'audio',
    title: 'SubhanAllahi wa bihamdihi',
    description: null,
    language: 'ar',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi',
    translation: 'Glory and praise be to Allah',
    source: 'Sahih al-Bukhari 6405 · Sahih Muslim 2691',
    body: null,
    mediaUrl: '/audio/dhikr/subhanallahiwabihamdihi.mp3',
  },
];

function matchesQuery(
  item: Parameters<typeof buildDhikrSearchText>[0],
  query: string
): boolean {
  if (!query) return true;
  const haystack = buildDhikrSearchText(item);
  return haystack.includes(normalizeDhikrSearch(query));
}

/**
 * Audio-only fallback used when the database is unreachable. It deliberately
 * never returns admin-created text/video because those only exist in the DB.
 * Seed rows have no collection or featured metadata, so those filters return
 * empty groups rather than unrelated audio.
 */
export function seedDhikrFallback(
  query = '',
  language: DhikrLanguage | 'all' = 'all',
  options: { collection?: string | null; featuredOnly?: boolean } = {}
): DhikrLibraryResponse {
  const filteredByMetadata = Boolean(options.collection || options.featuredOnly);
  const audio = filteredByMetadata
    ? []
    : SEED_DHIKR_ITEMS.filter(
        (item) =>
          (language === 'all' || item.language === language) && matchesQuery(item, query)
      ).map((item) =>
        toPublicDhikrItem({ ...item, featured: false, collections: [] })
      );

  return {
    audio,
    video: [],
    text: [],
    featured: [],
    collections: [],
    source: 'fallback',
  };
}

export function isDhikrLanguageOrAll(value: string): value is DhikrLanguage | 'all' {
  return value === 'all' || (DHIKR_LANGUAGES as readonly string[]).includes(value);
}
