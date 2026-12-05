import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildDhikrMediaMetadata,
  supportsMediaSession,
} from '@/lib/dhikr-media-session';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';

const item: DhikrLibraryItem = {
  id: 'item-1',
  type: 'audio',
  title: 'SubhanAllah',
  description: null,
  language: 'ar',
  arabic: null,
  transliteration: null,
  translation: null,
  source: null,
  body: null,
  mediaUrl: '/audio/dhikr/subhanallah.mp3',
  featured: false,
  collections: [{ id: 'morning', name: 'Morning Adhkar' }],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Dhikr Media Session helpers', () => {
  it('builds metadata with the first collection as album', () => {
    expect(buildDhikrMediaMetadata(item)).toEqual({
      title: 'SubhanAllah',
      artist: 'Noor',
      album: 'Morning Adhkar',
      artwork: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  });

  it('falls back to "Dhikr" when there is no collection', () => {
    expect(buildDhikrMediaMetadata({ ...item, collections: [] }).album).toBe('Dhikr');
  });

  it('detects Media Session support', () => {
    vi.stubGlobal('navigator', {});
    expect(supportsMediaSession()).toBe(false);
    vi.stubGlobal('navigator', { mediaSession: {} });
    expect(supportsMediaSession()).toBe(true);
  });
});
