/**
 * Audio upstream mapping tests — the shared resolver used by the per-ayah
 * proxies and the surah bundle endpoint. Guards the two failure modes that
 * break downloads silently: a wrong ayah→absolute mapping, and a folder
 * reciter losing its everyayah fallback.
 */
import { describe, it, expect } from 'vitest';
import {
  EVERYAYAH_TO_ISLAMIC,
  getAbsoluteAyahNumber,
  getAyahCount,
  getAudioUpstreamUrls,
  getSurahAndAyah,
  isKnownReciter,
} from '@/lib/audio-upstreams';
import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';

describe('absolute ayah mapping', () => {
  it('maps the first and last ayah of the Quran', () => {
    expect(getAbsoluteAyahNumber(1, 1)).toBe(1);
    expect(getAbsoluteAyahNumber(1, 7)).toBe(7);
    expect(getAbsoluteAyahNumber(2, 1)).toBe(8);
    expect(getAbsoluteAyahNumber(114, getAyahCount(114))).toBe(6236);
  });

  it('round-trips every surah boundary', () => {
    for (let surah = 1; surah <= 114; surah++) {
      const first = getAbsoluteAyahNumber(surah, 1);
      const last = getAbsoluteAyahNumber(surah, getAyahCount(surah));
      expect(getSurahAndAyah(first)).toEqual({ surah, ayah: 1 });
      expect(getSurahAndAyah(last)).toEqual({ surah, ayah: getAyahCount(surah) });
    }
  });

  it('rejects unknown surah numbers with zero ayahs', () => {
    expect(getAyahCount(0)).toBe(0);
    expect(getAyahCount(115)).toBe(0);
  });
});

describe('getAudioUpstreamUrls', () => {
  it('returns no upstreams for an unknown reciter', () => {
    expect(getAudioUpstreamUrls('not-a-reciter', 1)).toEqual([]);
    expect(isKnownReciter('not-a-reciter')).toBe(false);
  });

  it('puts the CDN first and everyayah last for a folder reciter', () => {
    // Alafasy_128kbps is mapped to ar.alafasy on the CDN.
    const urls = getAudioUpstreamUrls('Alafasy', 8); // Al-Baqara 1
    expect(urls[0]).toBe(`${AUDIO_CDN_BASE}/128/ar.alafasy/8.mp3`);
    expect(urls[urls.length - 1]).toBe(`${EVERYAYAH_BASE}/Alafasy_128kbps/002001.mp3`);
  });

  it('keeps everyayah as the only source for unmapped reciters', () => {
    // Husary_Muallim has no CDN twin in the map.
    expect(EVERYAYAH_TO_ISLAMIC['Husary_Muallim_128kbps']).toBeUndefined();
    const urls = getAudioUpstreamUrls('Husary_Muallim', 8);
    expect(urls).toEqual([`${EVERYAYAH_BASE}/Husary_Muallim_128kbps/002001.mp3`]);
  });

  it('uses the reciter quality for CDN reciters, honouring an override', () => {
    expect(getAudioUpstreamUrls('ar.alafasy', 1)[0]).toBe(
      `${AUDIO_CDN_BASE}/64/ar.alafasy/1.mp3`
    );
    expect(getAudioUpstreamUrls('ar.alafasy', 1, 128)[0]).toBe(
      `${AUDIO_CDN_BASE}/128/ar.alafasy/1.mp3`
    );
  });
});
