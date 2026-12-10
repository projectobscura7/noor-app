/**
 * Push-endpoint allowlist.
 *
 * A subscription endpoint is attacker-controlled input. Without an allowlist
 * the dispatcher would issue HTTPS requests to whatever host a caller stored,
 * turning Web Push into a blind SSRF primitive from inside the deployment.
 * Browsers use one of the major push services below; endpoints must be HTTPS
 * on the default port with no credentials.
 */
const PUSH_HOST_SUFFIXES = [
  // Chrome / Chromium / Edge (FCM, including the legacy android alias)
  'fcm.googleapis.com',
  'android.googleapis.com',
  // Firefox
  'push.services.mozilla.com',
  'updates.push.services.mozilla.com',
  // Safari
  'push.apple.com',
  'web.push.apple.com',
  // Windows (WNS shards like wns2-par02p.notify.windows.com)
  'notify.windows.com',
] as const;

export function isAllowedPushEndpoint(value: unknown): boolean {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) {
    return false;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }

  if (url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  // Only the HTTPS default; a custom port widens the SSRF surface.
  if (url.port && url.port !== '443') return false;

  const host = url.hostname.toLowerCase();
  return PUSH_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}
