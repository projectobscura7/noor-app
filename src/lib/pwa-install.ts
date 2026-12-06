/**
 * Shared PWA install flow.
 *
 * The native `beforeinstallprompt` event fires on `window`, but the event
 * object (the only way to trigger the browser's install dialog) must be
 * captured somewhere both the auto-install banner and the hero/CTA
 * "Install App" buttons can reach. This module is that single source of truth.
 */

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    /** Set by public/install-capture.js before hydration. */
    __noorInstallPrompt?: InstallPromptEvent | null;
    __noorInstallCaptureInstalled?: boolean;
  }
}

let deferredPrompt: InstallPromptEvent | null = null;

/**
 * The captured prompt. `public/install-capture.js` records the event before
 * hydration, so always consult `window` as well as the module variable —
 * a hot reload or a late module init would otherwise lose it.
 */
function getDeferredPrompt(): InstallPromptEvent | null {
  if (deferredPrompt) return deferredPrompt;
  if (typeof window !== 'undefined' && window.__noorInstallPrompt) {
    return window.__noorInstallPrompt;
  }
  return null;
}

/** Called from the window `beforeinstallprompt` listener. */
export function captureInstallPrompt(event: InstallPromptEvent): void {
  deferredPrompt = event;
  if (typeof window !== 'undefined') window.__noorInstallPrompt = event;
}

/** Called on `appinstalled` / after a successful prompt. */
export function clearInstallPrompt(): void {
  deferredPrompt = null;
  if (typeof window !== 'undefined') window.__noorInstallPrompt = null;
}

/** True when the browser currently offers an install prompt. */
export function hasInstallPrompt(): boolean {
  return getDeferredPrompt() !== null;
}

/**
 * Display modes that mean the page is running as an installed app. `fullscreen`
 * is deliberately excluded: a normal browser in F11 can match it, which would
 * incorrectly bounce the landing page into the app. The manifest requests
 * `standalone` only.
 */
const INSTALLED_DISPLAY_MODES = [
  'standalone',
  'window-controls-overlay',
  'minimal-ui',
] as const;

/** True when running as an installed app. */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (
    INSTALLED_DISPLAY_MODES.some(
      (mode) => window.matchMedia(`(display-mode: ${mode})`).matches
    )
  ) {
    return true;
  }
  // iOS Safari exposes navigator.standalone instead of display-mode
  return (window.navigator as { standalone?: boolean }).standalone === true;
}

/** True on iPhone / iPad / iPod (Safari has no install prompt API). */
export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export type InstallOutcome = 'installed' | 'dismissed' | 'unavailable';

/**
 * Shows the browser's native install dialog.
 *
 * - `installed`  — user accepted; the PWA is being downloaded/installed
 * - `dismissed`  — user closed the dialog
 * - `unavailable` — no prompt captured (iOS, Firefox, Safari desktop, …)
 *
 * The native prompt can only be consumed once, so the captured event is
 * released before prompting; browsers re-fire `beforeinstallprompt` on the
 * next page load while the app remains installable.
 */
export async function installPwa(): Promise<InstallOutcome> {
  const promptEvent = getDeferredPrompt();
  if (!promptEvent) return 'unavailable';
  deferredPrompt = null;
  if (typeof window !== 'undefined') window.__noorInstallPrompt = null;
  try {
    promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    return outcome === 'accepted' ? 'installed' : 'dismissed';
  } catch {
    return 'unavailable';
  }
}
