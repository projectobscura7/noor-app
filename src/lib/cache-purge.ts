/**
 * Purge per-user data from the Cache API on logout / account deletion.
 *
 * Cache Storage is origin-scoped, so the window can clean it directly — this
 * must NOT wait for `navigator.serviceWorker.ready` (it never resolves when no
 * worker is registered, which would hang sign-out). The worker message is a
 * best-effort extra for its in-memory bookkeeping.
 */
const KEEP_IN_APP_SHELL = new Set(['/', '/manifest.json', '/offline.html']);

export async function purgeUserCaches(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;

  try {
    navigator.serviceWorker?.controller?.postMessage({ type: 'PURGE_USER_CACHES' });
  } catch {
    // Messaging is best-effort.
  }

  try {
    const names = await caches.keys();
    await Promise.all(
      names.map(async (name) => {
        if (/-api$/.test(name)) {
          await caches.delete(name);
          return;
        }
        if (/-app-shell$/.test(name)) {
          const cache = await caches.open(name);
          const requests = await cache.keys();
          await Promise.all(
            requests
              .filter((req) => {
                const path = new URL(req.url).pathname;
                return !KEEP_IN_APP_SHELL.has(path) && !path.startsWith('/icons/');
              })
              .map((req) => cache.delete(req))
          );
        }
        // quran text/audio/static caches contain no user data — keep them.
      })
    );
  } catch {
    // Storage can be unavailable (private mode, quota) — sign-out proceeds.
  }
}
