'use client';

import { useEffect, useState } from 'react';

export function PwaRegister() {
  const [isOnline, setIsOnline] = useState(true);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    setIsOnline(navigator.onLine);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    let updateInterval: ReturnType<typeof setInterval> | undefined;
    let syncInterval: ReturnType<typeof setInterval> | undefined;
    let controllerHandler: (() => void) | undefined;

    (async () => {
      try {
        // A first visit has no controller; the `controllerchange` that fires
        // when the new worker claims the page must not reload it (that caused
        // a visible flash and interrupted in-flight work).
        const hadController = Boolean(navigator.serviceWorker.controller);
        // NOTE: never unregister/clear caches in dev — the service worker +
        // manifest is exactly what makes `beforeinstallprompt` fire, so
        // wiping it here is what broke the Install button on localhost.
        const reg = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });

        // Auto-check for updates every 30 minutes
        updateInterval = setInterval(() => {
          reg.update().catch(() => {});
        }, 30 * 60 * 1000);

        // Background sync for prayer times (if supported)
        if ('sync' in reg) {
          const syncManager = reg.sync as any;
          syncInterval = setInterval(() => {
            syncManager.register('sync-prayer-times').catch(() => {});
          }, 60 * 60 * 1000);
        }

        let refreshing = false;
        controllerHandler = () => {
          if (refreshing || !hadController) return;
          refreshing = true;
          if (updateInterval) clearInterval(updateInterval);
          window.location.reload();
        };
        navigator.serviceWorker.addEventListener('controllerchange', controllerHandler);
      } catch {
        // Service worker registration failed — app still works without it
      }
    })();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (updateInterval) clearInterval(updateInterval);
      if (syncInterval) clearInterval(syncInterval);
      if (controllerHandler) {
        navigator.serviceWorker.removeEventListener('controllerchange', controllerHandler);
      }
    };
  }, []);

  return (
    <div
      id="noor-online-indicator"
      className={`fixed bottom-24 end-4 z-50 transition-all duration-300 px-3 py-1.5 rounded-full text-xs font-medium shadow-lg ${
        isOnline
          ? 'bg-emerald-600 text-white opacity-0 pointer-events-none'
          : 'bg-amber-600 text-white opacity-100 pointer-events-auto'
      }`}
      aria-live="polite"
    >
      <span className="flex items-center gap-1.5">
        {isOnline ? (
          <>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
            <span>Online</span>
          </>
        ) : (
          <>
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m13.137 0l-3.536 3.536M9.172 14.828L5.636 18.364M18.364 18.364l3.536 3.536" />
            </svg>
            <span>Offline</span>
          </>
        )}
      </span>
    </div>
  );
}