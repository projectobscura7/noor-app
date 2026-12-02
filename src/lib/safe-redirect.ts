/**
 * Same-origin redirect sanitizer for user-supplied `callbackUrl` values.
 *
 * Auth screens read `?callbackUrl=` from the query string. The credentials
 * login path calls `router.push(callbackUrl)` directly, which bypasses
 * next-auth's callback validation and would allow an open redirect to
 * `https://evil.example` (or `//evil.example`). Every consumer must funnel the
 * raw value through this helper.
 *
 * Rules: only absolute paths on this origin are accepted. Protocol-relative
 * URLs, absolute URLs, backslashes (browsers normalize `\` to `/`), control
 * characters and non-path schemes are replaced with the caller's fallback.
 */

const PLACEHOLDER_ORIGIN = 'http://noor.invalid';

export function safeCallbackUrl(
  raw: string | null | undefined,
  fallback: string = '/account'
): string {
  if (!raw) return fallback;

  // Control characters can smuggle headers/schemes; backslashes are treated as
  // slashes by browsers and can turn `/\evil.example` into `//evil.example`.
  for (const char of raw) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f || char === '\\') return fallback;
  }

  // Must be a path, never a protocol-relative or absolute URL.
  if (!raw.startsWith('/') || raw.startsWith('//')) return fallback;

  try {
    const url = new URL(raw, PLACEHOLDER_ORIGIN);
    if (url.origin !== PLACEHOLDER_ORIGIN) return fallback;
    // Defence in depth for encoded slashes that some clients normalize.
    if (url.pathname.startsWith('//') || url.pathname.includes('\\')) {
      return fallback;
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return fallback;
  }
}
