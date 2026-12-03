/**
 * Shared Dhikr configuration.
 *
 * The admin form, API validation, public tabs and language chips all read
 * these lists so a new type/language/limits change is made in one place.
 */
export const DHIKR_TYPES = ['audio', 'video', 'text'] as const;
export type DhikrType = (typeof DHIKR_TYPES)[number];

export const DHIKR_LANGUAGES = ['ar', 'en', 'az'] as const;
export type DhikrLanguage = (typeof DHIKR_LANGUAGES)[number];

export const DHIKR_TYPE_LABEL_KEYS: Record<DhikrType, string> = {
  audio: 'dhikr.sections.audio',
  video: 'dhikr.sections.video',
  text: 'dhikr.sections.read',
};

export const DHIKR_LANGUAGE_LABEL_KEYS: Record<DhikrLanguage, string> = {
  ar: 'dhikr.languages.ar',
  en: 'dhikr.languages.en',
  az: 'dhikr.languages.az',
};

export const DHIKR_MEDIA_TYPES = ['audio', 'video'] as const;
export type DhikrMediaType = (typeof DHIKR_MEDIA_TYPES)[number];

export const DHIKR_MAX_FILE_BYTES = 50 * 1024 * 1024;

export const DHIKR_MEDIA_FORMATS: Record<
  DhikrMediaType,
  { extensions: readonly string[]; mimeByExtension: Record<string, string> }
> = {
  audio: {
    extensions: ['.mp3', '.m4a', '.aac', '.ogg', '.wav'],
    mimeByExtension: {
      '.mp3': 'audio/mpeg',
      '.m4a': 'audio/mp4',
      '.aac': 'audio/aac',
      '.ogg': 'audio/ogg',
      '.wav': 'audio/wav',
    },
  },
  video: {
    extensions: ['.mp4', '.webm', '.ogv'],
    mimeByExtension: {
      '.mp4': 'video/mp4',
      '.webm': 'video/webm',
      '.ogv': 'video/ogg',
    },
  },
};

export const DHIKR_LIMITS = {
  title: 300,
  description: 5_000,
  arabic: 5_000,
  transliteration: 5_000,
  translation: 10_000,
  source: 500,
  body: 20_000,
  query: 100,
  sortOrder: 100_000,
} as const;

/** Fields concatenated into the normalized searchText column. */
export const DHIKR_SEARCH_FIELDS = [
  'title',
  'description',
  'arabic',
  'transliteration',
  'translation',
  'source',
  'body',
] as const;

export type DhikrSearchField = (typeof DHIKR_SEARCH_FIELDS)[number];

export function isDhikrType(value: unknown): value is DhikrType {
  return typeof value === 'string' && (DHIKR_TYPES as readonly string[]).includes(value);
}

export function isDhikrLanguage(value: unknown): value is DhikrLanguage {
  return (
    typeof value === 'string' && (DHIKR_LANGUAGES as readonly string[]).includes(value)
  );
}

export function isDhikrMediaType(value: unknown): value is DhikrMediaType {
  return (
    typeof value === 'string' && (DHIKR_MEDIA_TYPES as readonly string[]).includes(value)
  );
}

export function dhikrTypeNeedsMedia(type: DhikrType): type is DhikrMediaType {
  return type === 'audio' || type === 'video';
}
