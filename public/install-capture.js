/*
 * Early `beforeinstallprompt` capture.
 *
 * Chrome/Edge fire this event once the app becomes installable — often BEFORE
 * React finishes hydrating. A listener registered in a useEffect can miss it
 * entirely, which makes the "Install App" buttons silently do nothing.
 *
 * This tiny deferred script runs before the app bundle, stashes the event on
 * `window.__noorInstallPrompt`, and notifies the app via a DOM event.
 * It must stay dependency-free and CSP-safe (same-origin script).
 */
(function () {
  if (window.__noorInstallCaptureInstalled) return;
  window.__noorInstallCaptureInstalled = true;

  window.addEventListener('beforeinstallprompt', function (event) {
    // Suppress the browser's own mini-infobar; we present our own UI.
    event.preventDefault();
    window.__noorInstallPrompt = event;
    try {
      window.dispatchEvent(new Event('noor:installprompt'));
    } catch (_) {
      /* no-op */
    }
  });

  window.addEventListener('appinstalled', function () {
    window.__noorInstallPrompt = null;
    try {
      window.dispatchEvent(new Event('noor:appinstalled'));
    } catch (_) {
      /* no-op */
    }
  });
})();
