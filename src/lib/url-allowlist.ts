/**
 * SSRF guard (Phase A5, docs/BACKEND-AUDIT.md finding #5).
 * External ebook URLs must be https and belong to an allowlisted domain.
 * Applied by /api/ebooks/[id]/stream and /api/ebooks/[id]/download before
 * fetching or redirecting to any stored fileUrl.
 */

const ALLOWED_EBOOK_DOMAINS = new Set([
  'archive.org',
  'ia*.us.archive.org',
  'emanlibrary.com',
  'www.emanlibrary.com',
]);

const BLOB_HOST = 'blob.vercel-storage.com';

/**
 * Hosts the server may proxy/redirect to for ebook content.
 *
 * D3: when the blob storage driver is configured, uploaded ebooks live on
 * `*.public.blob.vercel-storage.com`; that host is trusted **only** while a blob
 * token exists, so the guard stays tight on local-only deployments.
 */
export function isAllowedEbookUrl(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') return false;

  const host = url.hostname.toLowerCase();

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    if (host === BLOB_HOST || host.endsWith(`.${BLOB_HOST}`)) return true;
  }

  for (const pattern of ALLOWED_EBOOK_DOMAINS) {
    if (pattern.includes('*')) {
      // Wildcard match, e.g. ia*.us.archive.org
      const escaped = pattern.replace(/\./g, '\\.').replace(/\*/g, '[^.]+');
      const regex = new RegExp('^' + escaped + '$');
      if (regex.test(host)) return true;
    } else if (host === pattern) {
      return true;
    }
  }
  return false;
}
