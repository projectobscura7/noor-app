/**
 * Web Push VAPID configuration.
 *
 * Kept dependency-free on purpose: the middleware (`src/proxy.ts`) imports the
 * app-init scheduler, so this module must not pull `web-push` (a Node-only
 * package) into the middleware bundle. The transport lives in
 * `push-transport.ts`, which only Node route handlers and the job queue load.
 */

const PUBLIC_KEY = (process.env.VAPID_PUBLIC_KEY || '').trim();
const PRIVATE_KEY = (process.env.VAPID_PRIVATE_KEY || '').trim();
const SUBJECT = (process.env.VAPID_SUBJECT || 'mailto:noreply@example.com').trim();

export interface VapidDetails {
  subject: string;
  publicKey: string;
  privateKey: string;
}

export function pushConfigured(): boolean {
  return PUBLIC_KEY.length > 0 && PRIVATE_KEY.length > 0;
}

/** Public key handed to `pushManager.subscribe`; null when push is off. */
export function publicVapidKey(): string | null {
  return pushConfigured() ? PUBLIC_KEY : null;
}

export function getVapidDetails(): VapidDetails | null {
  if (!pushConfigured()) return null;
  return { subject: SUBJECT, publicKey: PUBLIC_KEY, privateKey: PRIVATE_KEY };
}
