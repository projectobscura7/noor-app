import {
  DHIKR_LIMITS,
  isDhikrLanguage,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';

export interface DhikrFormValues {
  title: string;
  description: string | null;
  language: DhikrLanguage;
  arabic: string | null;
  transliteration: string | null;
  translation: string | null;
  source: string | null;
  body: string | null;
  published: boolean;
  sortOrder: number;
}

export interface ParsedDhikrForm {
  values?: DhikrFormValues;
  file: File | null;
  error?: string;
}

function limited(
  formData: FormData,
  key: string,
  max: number,
  label: string
): { value: string | null; error: string | null } {
  const raw = ((formData.get(key) as string) || '').trim();
  if (raw.length > max) {
    return { value: null, error: `${label} must be at most ${max} characters` };
  }
  return { value: raw || null, error: null };
}

/** Validate shared multipart fields; media validation happens in dhikr-media. */
export function parseDhikrForm(
  formData: FormData,
  type: DhikrType,
  requireMedia: boolean
): ParsedDhikrForm {
  const titleRaw = ((formData.get('title') as string) || '').trim();
  if (!titleRaw) return { file: null, error: 'Title is required' };
  if (titleRaw.length > DHIKR_LIMITS.title) {
    return { file: null, error: `Title must be at most ${DHIKR_LIMITS.title} characters` };
  }

  const description = limited(formData, 'description', DHIKR_LIMITS.description, 'Description');
  const arabic = limited(formData, 'arabic', DHIKR_LIMITS.arabic, 'Arabic text');
  const transliteration = limited(
    formData,
    'transliteration',
    DHIKR_LIMITS.transliteration,
    'Transliteration'
  );
  const translation = limited(formData, 'translation', DHIKR_LIMITS.translation, 'Translation');
  const source = limited(formData, 'source', DHIKR_LIMITS.source, 'Source');
  const body = limited(formData, 'body', DHIKR_LIMITS.body, 'Body');
  const fieldError =
    description.error ||
    arabic.error ||
    transliteration.error ||
    translation.error ||
    source.error ||
    body.error;
  if (fieldError) return { file: null, error: fieldError };

  const languageRaw = ((formData.get('language') as string) || 'en').trim();
  if (!isDhikrLanguage(languageRaw)) {
    return { file: null, error: 'Language must be ar, en or az' };
  }

  const fileField = formData.get('file');
  const file = fileField instanceof File && fileField.size > 0 ? fileField : null;
  if (type === 'text' && file) {
    return { file: null, error: 'Text entries cannot have a media file' };
  }
  if (type !== 'text' && requireMedia && !file) {
    return { file: null, error: 'Audio/video file is required' };
  }
  if (
    type === 'text' &&
    !arabic.value &&
    !translation.value &&
    !body.value
  ) {
    return { file: null, error: 'Add Arabic text, a translation, or a body' };
  }

  const sortRaw = parseInt((formData.get('sortOrder') as string) || '0', 10);
  const sortOrder =
    Number.isFinite(sortRaw) && sortRaw >= 0
      ? Math.min(sortRaw, DHIKR_LIMITS.sortOrder)
      : 0;

  return {
    file,
    values: {
      title: titleRaw,
      description: description.value,
      language: languageRaw,
      arabic: arabic.value,
      transliteration: transliteration.value,
      translation: translation.value,
      source: source.value,
      body: body.value,
      published: formData.get('published') !== 'false',
      sortOrder,
    },
  };
}
