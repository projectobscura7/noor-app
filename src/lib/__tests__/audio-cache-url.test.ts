import { beforeEach, describe, expect, it } from 'vitest';
import {
  ayahAudioUrl,
  getAbsoluteAyahNumber,
  getSurahAndAyah,
  setReciterCatalog,
} from '@/lib/audio-cache';
import { reciters } from '@/data/surahs';

beforeEach(() => {
  setReciterCatalog(reciters);
});

describe('getAbsoluteAyahNumber', () => {
  it('maps surah/ayah to the global ayah index', () => {
    expect(getAbsoluteAyahNumber(1, 1)).toBe(1);
    expect(getAbsoluteAyahNumber(2, 255)).toBe(262);
    expect(getSurahAndAyah(262)).toEqual({ surah: 2, ayah: 255 });
  });
});

describe('ayahAudioUrl', () => {
  it('builds the cdns per-ayah proxy URL with the reciter quality', () => {
    expect(ayahAudioUrl('ar.alafasy', 262)).toBe('/api/quran/audio/ar.alafasy/262?quality=64');
    expect(ayahAudioUrl('ar.minshawi', 1)).toBe('/api/quran/audio/ar.minshawi/1?quality=128');
  });

  it('uses everyayah folder URLs with zero-padded surah and ayah', () => {
    expect(ayahAudioUrl('Alafasy', 262)).toBe(
      '/api/quran/audio/everyayah/Alafasy_128kbps/002255'
    );
    expect(ayahAudioUrl('Husary', 8)).toBe('/api/quran/audio/everyayah/Husary_128kbps/002001');
  });

  it('falls back to the default per-ayah reciter for unknown and surah-streaming reciters', () => {
    setReciterCatalog([
      ...reciters,
      {
        id: 'custom-stream',
        name: 'Custom Streamer',
        nameArabic: 'قارئ',
        style: 'Murattal',
        surahUrl: 'https://cdn.example/audio/{surah}.mp3',
      },
    ]);

    expect(ayahAudioUrl('custom-stream', 262)).toBe('/api/quran/audio/ar.alafasy/262');
    expect(ayahAudioUrl('missing', 7)).toBe('/api/quran/audio/ar.alafasy/7');
  });
});
