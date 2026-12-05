import type { DhikrLibraryItem } from '@/lib/dhikr-content';

export interface DhikrMediaMetadata {
  title: string;
  artist: string;
  album: string;
  artwork: Array<{ src: string; sizes: string; type: string }>;
}

export function supportsMediaSession(): boolean {
  return typeof navigator !== 'undefined' && 'mediaSession' in navigator;
}

export function buildDhikrMediaMetadata(item: DhikrLibraryItem): DhikrMediaMetadata {
  const collection = item.collections[0]?.name;
  return {
    title: item.title,
    artist: 'Noor',
    album: collection ?? 'Dhikr',
    artwork: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
