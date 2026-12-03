/**
 * Dhikr content catalogue.
 *
 * The screen is data-driven: adding an entry (or media) only changes this
 * file. `id` is also the suffix for the localized `dhikr.descriptions.*`
 * and `dhikr.reward.*` message keys; the MP3s live in public/audio/dhikr/.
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
  /** Self-hosted clip; omitted entries simply render without a play button. */
  audioUrl?: string;
  /** Reserved for a later video pass. */
  videoUrl?: string;
}

export const DHIKR_CONTENT: readonly DhikrContentItem[] = [
  {
    id: 'subhanallah',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    source: 'Sahih Muslim 596–597',
    audioUrl: '/audio/dhikr/subhanallah.mp3',
  },
  {
    id: 'alhamdulillah',
    arabic: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ',
    transliteration: "Alhamdulillahil-ladhi ahyana ba'da ma amatana wa ilayhin-nushur",
    source: 'Sahih al-Bukhari 6314',
    audioUrl: '/audio/dhikr/alhamdulillah.mp3',
  },
  {
    id: 'allahuakbar',
    arabic: 'اللَّهُ أَكْبَرُ',
    transliteration: 'Allahu Akbar',
    source: 'Sahih Muslim 596–597',
    audioUrl: '/audio/dhikr/allahuakbar.mp3',
  },
  {
    id: 'lailahaillallah',
    arabic: 'لَا إِلَهَ إِلَّا اللَّهُ',
    transliteration: 'La ilaha illallah',
    source: "Jami' at-Tirmidhi 3383",
    audioUrl: '/audio/dhikr/lailahaillallah.mp3',
  },
  {
    id: 'astaghfirullah',
    arabic: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    transliteration: 'Astaghfirullah wa atubu ilayh',
    source: 'Sahih Muslim 2702',
    audioUrl: '/audio/dhikr/astaghfirullah.mp3',
  },
  {
    id: 'lahawla',
    arabic: 'بِسْمِ اللَّهِ تَوَكَّلْتُ عَلَى اللَّهِ وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    transliteration: "Bismillah, tawakkaltu 'ala Allah, wa la hawla wa la quwwata illa billah",
    source: 'Sunan Abu Dawud 5095',
    audioUrl: '/audio/dhikr/lahawla.mp3',
  },
  {
    id: 'subhanallahiwabihamdihi',
    arabic: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    transliteration: 'SubhanAllahi wa bihamdihi',
    source: 'Sahih al-Bukhari 6405 · Sahih Muslim 2691',
    audioUrl: '/audio/dhikr/subhanallahiwabihamdihi.mp3',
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
