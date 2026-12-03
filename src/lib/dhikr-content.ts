/**
 * Dhikr content catalogue.
 *
 * The screen is data-driven: adding an entry (or an audio/video URL later)
 * only changes this file. `id` is also the suffix for the localized
 * `dhikr.descriptions.*` and `dhikr.reward.*` message keys.
 */
export type DhikrContentId =
  | 'subhanallah'
  | 'alhamdulillah'
  | 'allahuakbar'
  | 'lailahaillallah'
  | 'astaghfirullah'
  | 'lahawla'
  | 'subhanallahiwabihamdihi';

export interface DhikrContentItem {
  id: DhikrContentId;
  arabic: string;
  transliteration: string;
  /** Hadith/Qur'an reference shown with the entry. */
  source: string;
  /** Reserved for the next content pass; the library renders a player when set. */
  audioUrl?: string;
  videoUrl?: string;
}

export const DHIKR_CONTENT: readonly DhikrContentItem[] = [
  {
    id: 'subhanallah',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    source: 'Sahih Muslim 596–597',
  },
  {
    id: 'alhamdulillah',
    arabic: 'الْحَمْدُ لِلَّهِ',
    transliteration: 'Alhamdulillah',
    source: 'Sahih Muslim 596–597',
  },
  {
    id: 'allahuakbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar',
    source: 'Sahih Muslim 596–597',
  },
  {
    id: 'lailahaillallah',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ',
    transliteration: 'La ilaha illallah',
    source: "Jami' at-Tirmidhi 3383",
  },
  {
    id: 'astaghfirullah',
    arabic: 'أَسْتَغْفِرُ اللَّهَ',
    transliteration: 'Astaghfirullah',
    source: 'Sahih al-Bukhari 6307',
  },
  {
    id: 'lahawla',
    arabic: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    transliteration: 'La hawla wa la quwwata illa billah',
    source: 'Sahih al-Bukhari 6384',
  },
  {
    id: 'subhanallahiwabihamdihi',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi',
    source: 'Sahih al-Bukhari 6405 · Sahih Muslim 2691',
  },
];

const DAY_MS = 86_400_000;

/** Stable “dhikr of the day” selection based on the viewer's local date. */
export function dhikrOfTheDay(
  date: Date = new Date(),
  items: readonly DhikrContentItem[] = DHIKR_CONTENT
): DhikrContentItem {
  if (items.length === 0) {
    throw new Error('dhikrOfTheDay requires at least one item');
  }

  const days = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS
  );
  const index = ((days % items.length) + items.length) % items.length;
  return items[index];
}
