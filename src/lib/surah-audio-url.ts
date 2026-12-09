/**
 * Validation for admin-configured full-surah audio URL templates.
 *
 * The template is substituted server-side and fetched by our audio proxy, so it
 * is an SSRF surface. Only HTTPS URLs on a small host allowlist are accepted;
 * the concrete URL is re-validated after substitution. Redirects are re-checked
 * per hop by the streaming proxy (see `isAllowedSurahAudioUrl`).
 */

const MAX_TEMPLATE_LENGTH = 2000;

/** Exact hosts that may serve full-surah audio. */
const ALLOWED_HOSTS = new Set([
  'cdn.islamic.network',
  'everyayah.com',
  'verses.quran.com',
  'the-quran-project.github.io',
  'archive.org',
]);

export type SurahUrlValidation =
  | { valid: true; template: string }
  | { valid: false; reason: string };

export function isAllowedSurahAudioHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (ALLOWED_HOSTS.has(host)) return true;
  // Internet Archive serves audio from per-item storage nodes.
  if (host.endsWith('.archive.org')) return true;
  // Vercel Blob public bucket URLs.
  if (host.endsWith('.public.blob.vercel-storage.com')) return true;
  return false;
}

/** A concrete URL for one upstream hop (used for redirect validation too). */
export function isAllowedSurahAudioUrl(url: URL): boolean {
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !url.port &&
    !url.hash &&
    isAllowedSurahAudioHost(url.hostname)
  );
}

/**
 * Validate a `{surah}` URL template: exactly one placeholder, HTTPS only, no
 * credentials/default-foreign port/fragment, allowlisted host, ≤2000 chars.
 */
export function validateSurahUrlTemplate(value: unknown): SurahUrlValidation {
  if (typeof value !== 'string') {
    return { valid: false, reason: 'template must be a string' };
  }
  const template = value.trim();
  if (!template) return { valid: false, reason: 'template is empty' };
  if (template.length > MAX_TEMPLATE_LENGTH) {
    return { valid: false, reason: `template must be at most ${MAX_TEMPLATE_LENGTH} characters` };
  }

  const placeholders = template.match(/\{surah\}/g) ?? [];
  if (placeholders.length !== 1) {
    return { valid: false, reason: 'template must contain exactly one {surah} placeholder' };
  }
  // Only the surah placeholder is supported.
  if (/[{}]/.test(template.replace('{surah}', ''))) {
    return { valid: false, reason: 'template contains an unsupported placeholder' };
  }

  let parsed: URL;
  try {
    parsed = new URL(template.replace('{surah}', '001'));
  } catch {
    return { valid: false, reason: 'template is not a valid URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'template must use https' };
  }
  if (parsed.username || parsed.password) {
    return { valid: false, reason: 'template must not contain credentials' };
  }
  // URL normalizes a default :443 away; any remaining port is a custom port.
  if (parsed.port) {
    return { valid: false, reason: 'template must not use a custom port' };
  }
  if (parsed.hash) {
    return { valid: false, reason: 'template must not contain a fragment' };
  }
  if (!isAllowedSurahAudioHost(parsed.hostname)) {
    return { valid: false, reason: 'template host is not allowed' };
  }

  return { valid: true, template };
}

/**
 * Substitute the zero-padded surah number into a validated template.
 * Returns null for an invalid template, surah number, or concrete URL.
 */
export function buildSurahAudioUrl(template: unknown, surahNumber: number): string | null {
  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    return null;
  }
  const validation = validateSurahUrlTemplate(template);
  if (!validation.valid) return null;

  const substituted = validation.template.replace(
    '{surah}',
    String(surahNumber).padStart(3, '0')
  );

  // Defense in depth: validate the concrete URL, not just the template.
  try {
    if (!isAllowedSurahAudioUrl(new URL(substituted))) return null;
  } catch {
    return null;
  }
  return substituted;
}
