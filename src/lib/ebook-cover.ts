import { z } from 'zod';

/**
 * Covers are rendered as <img src> in the app. Allow an https URL (external
 * hosts are permitted by the CSP `img-src https:`) or a site-relative path.
 * Reject protocol-relative/`//host` paths, control characters and data/js URLs.
 */
export function isSafeEbookCoverUrl(value: string): boolean {
  if (!value) return true;
  if (value.length > 500) return false;
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return false;
  }
  if (/\s/.test(value)) return false;
  if (value.startsWith('/')) {
    return !value.startsWith('//') && !value.startsWith('/\\');
  }
  return /^https:\/\/[^\s]+$/i.test(value);
}

export const ebookCoverUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(isSafeEbookCoverUrl, 'Cover must be an https URL or a site-relative path');
