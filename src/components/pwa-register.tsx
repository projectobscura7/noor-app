'use client';

import { useEffect } from 'react';

export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    (async () => {
      try {
        // In production, do a clean update. In dev, clear old caches.
        if (process.env.NODE_ENV === 'development') {
          const regs = await navigator.serviceWorker.getRegistrations();
          for (const reg of regs) {
            await reg.unregister();
          }
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map(k => caches.delete(k)));
          }
        }

        // Register service worker
        const reg = await navigator.serviceWorker.register('/sw.js', {
          updateViaCache: 'none',
        });

        // Auto-check for updates every 30 minutes
        const interval = setInterval(() => {
          reg.update().catch(() => {});
        }, 30 * 60 * 1000);

        // Reload when new SW activates
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          clearInterval(interval);
          window.location.reload();
        });

        return () => clearInterval(interval);
      } catch {
        // Service worker registration failed — app still works without it
      }
    })();
  }, []);

  return null;
}