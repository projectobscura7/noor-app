/**
 * Canonical book language codes + normalization.
 * Static ebooks, admin uploads, and filter chips all used different formats
 * ('Azeri' vs 'az' vs 'Azerbaijani') — this module maps everything to ISO codes.
 */

export const BOOK_LANGUAGES: { code: string; name: string; nativeName: string; flag: string }[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇬🇧' },
  { code: 'az', name: 'Azerbaijani', nativeName: 'Azərbaycan', flag: '🇦🇿' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', flag: '🇹🇷' },
  { code: 'ka', name: 'Georgian', nativeName: 'ქართული', flag: '🇬🇪' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', flag: '🇵🇰' },
  { code: 'ms', name: 'Malay', nativeName: 'Bahasa Melayu', flag: '🇲🇾' },
  { code: 'fr', name: 'French', nativeName: 'Français', flag: '🇫🇷' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', flag: '🇮🇩' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇧🇩' },
  { code: 'other', name: 'Other', nativeName: 'Other', flag: '🌐' },
];

const ALIASES: Record<string, string> = {
  'english': 'en',
  'aze': 'az',
  'azeri': 'az',
  'azerbaijani': 'az',
  'azərbaycan': 'az',
  'turkish': 'tr',
  'türkçe': 'tr',
  'georgian': 'ka',
  'ქართული': 'ka',
  'russian': 'ru',
  'русский': 'ru',
  'arabic': 'ar',
  'العربية': 'ar',
  'urdu': 'ur',
  'malay': 'ms',
  'french': 'fr',
  'français': 'fr',
  'indonesian': 'id',
  'bengali': 'bn',
};

/** Normalize any language string ('Azeri', 'az', 'Azerbaijani') → ISO code ('az') */
export function normalizeLanguage(raw: string | null | undefined): string {
  if (!raw) return 'other';
  const trimmed = raw.trim();
  if (trimmed.length === 2) return trimmed.toLowerCase();
  const alias = ALIASES[trimmed.toLowerCase()];
  if (alias) return alias;
  return 'other';
}

/** Get display info for a language code */
export function getLanguageInfo(code: string) {
  return BOOK_LANGUAGES.find(l => l.code === code) || BOOK_LANGUAGES[BOOK_LANGUAGES.length - 1];
}

/** Build a unique, sorted language list from raw book data */
export function buildLanguageFilterList(books: { language: string }[]) {
  const seen = new Set<string>();
  const result: { code: string; name: string; nativeName: string; flag: string }[] = [];
  for (const book of books) {
    const code = normalizeLanguage(book.language);
    if (!seen.has(code)) {
      seen.add(code);
      result.push(getLanguageInfo(code));
    }
  }
  // Sort: English first, then alphabetical
  return result.sort((a, b) => {
    if (a.code === 'en') return -1;
    if (b.code === 'en') return 1;
    return a.name.localeCompare(b.name);
  });
}
