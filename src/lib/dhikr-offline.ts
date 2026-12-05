'use client';

/**
 * User-initiated offline media for admin-uploaded Dhikr audio/video.
 * The same cache name is read by the service worker, so downloaded files play
 * offline without changing the media URLs used by the player.
 */
export const DHIKR_MEDIA_CACHE = 'dhikr-media-v1';

export function isDownloadableDhikrMedia(url: string | null | undefined): boolean {
  return typeof url === 'string' && url.startsWith('/api/dhikr/media/');
}

function absoluteUrl(url: string): string {
  return new URL(url, window.location.origin).toString();
}

function cacheSupported(): boolean {
  return typeof window !== 'undefined' && 'caches' in window;
}

export async function isDhikrMediaDownloaded(url: string): Promise<boolean> {
  if (!isDownloadableDhikrMedia(url) || !cacheSupported()) return false;
  try {
    const cache = await caches.open(DHIKR_MEDIA_CACHE);
    return Boolean(await cache.match(absoluteUrl(url)));
  } catch {
    return false;
  }
}

export async function downloadDhikrMedia(url: string): Promise<number> {
  if (!isDownloadableDhikrMedia(url) || !cacheSupported()) {
    throw new Error('Offline media is not supported in this browser');
  }

  // A user gesture is the right time to ask the browser not to evict us.
  await navigator.storage?.persist?.().catch(() => false);

  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) {
    throw new Error(`Download failed (${response.status})`);
  }

  const blob = await response.clone().blob();
  const cache = await caches.open(DHIKR_MEDIA_CACHE);
  await cache.put(absoluteUrl(url), response);
  return blob.size;
}

export async function removeDhikrMediaDownload(url: string): Promise<void> {
  if (!isDownloadableDhikrMedia(url) || !cacheSupported()) return;
  try {
    const cache = await caches.open(DHIKR_MEDIA_CACHE);
    await cache.delete(absoluteUrl(url));
  } catch {
    // Cache deletion is best-effort.
  }
}
