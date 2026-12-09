import { describe, expect, it } from 'vitest';
import {
  buildSurahAudioUrl,
  isAllowedSurahAudioUrl,
  validateSurahUrlTemplate,
} from '@/lib/surah-audio-url';

const CDN_TEMPLATE =
  'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/{surah}.mp3';

describe('validateSurahUrlTemplate', () => {
  it('accepts an allowlisted https template with one placeholder', () => {
    expect(validateSurahUrlTemplate(CDN_TEMPLATE)).toEqual({
      valid: true,
      template: CDN_TEMPLATE,
    });
    expect(
      validateSurahUrlTemplate('https://everyayah.com/data/surahs/{surah}.mp3').valid
    ).toBe(true);
    expect(
      validateSurahUrlTemplate('https://ia800.us.archive.org/items/x/{surah}.mp3').valid
    ).toBe(true);
    expect(
      validateSurahUrlTemplate(
        'https://store.public.blob.vercel-storage.com/quran/{surah}.mp3'
      ).valid
    ).toBe(true);
  });

  it('rejects non-strings, empty values and overlong templates', () => {
    expect(validateSurahUrlTemplate(null).valid).toBe(false);
    expect(validateSurahUrlTemplate('').valid).toBe(false);
    expect(
      validateSurahUrlTemplate(`https://everyayah.com/${'a'.repeat(2000)}/{surah}.mp3`).valid
    ).toBe(false);
  });

  it('requires exactly one {surah} placeholder', () => {
    expect(validateSurahUrlTemplate('https://everyayah.com/data/surahs/001.mp3').valid).toBe(false);
    expect(
      validateSurahUrlTemplate('https://everyayah.com/data/{surah}/{surah}.mp3').valid
    ).toBe(false);
    expect(
      validateSurahUrlTemplate('https://everyayah.com/data/{other}/{surah}.mp3').valid
    ).toBe(false);
  });

  it('rejects insecure, credentialled, ported and fragmented URLs', () => {
    expect(
      validateSurahUrlTemplate('http://cdn.islamic.network/quran/{surah}.mp3').valid
    ).toBe(false);
    expect(
      validateSurahUrlTemplate('https://user:pass@cdn.islamic.network/{surah}.mp3').valid
    ).toBe(false);
    expect(
      validateSurahUrlTemplate('https://cdn.islamic.network:8443/{surah}.mp3').valid
    ).toBe(false);
    expect(
      validateSurahUrlTemplate('https://cdn.islamic.network/{surah}.mp3#frag').valid
    ).toBe(false);
  });

  it('rejects hosts outside the audio allowlist', () => {
    expect(validateSurahUrlTemplate('https://example.test/{surah}.mp3').valid).toBe(false);
    expect(validateSurahUrlTemplate('https://cdn.islamic.network.evil.test/{surah}.mp3').valid).toBe(false);
    expect(validateSurahUrlTemplate('https://{surah}.evil.test/x.mp3').valid).toBe(false);
  });

  it('rejects something that is not a URL at all', () => {
    expect(validateSurahUrlTemplate('not a url {surah}').valid).toBe(false);
  });
});

describe('buildSurahAudioUrl', () => {
  it('pads the surah number to three digits', () => {
    expect(buildSurahAudioUrl(CDN_TEMPLATE, 2)).toBe(
      'https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy/002.mp3'
    );
    expect(buildSurahAudioUrl(CDN_TEMPLATE, 114)).toContain('/114.mp3');
  });

  it('rejects out-of-range or non-integer surah numbers', () => {
    expect(buildSurahAudioUrl(CDN_TEMPLATE, 0)).toBeNull();
    expect(buildSurahAudioUrl(CDN_TEMPLATE, 115)).toBeNull();
    expect(buildSurahAudioUrl(CDN_TEMPLATE, 1.5)).toBeNull();
  });

  it('rejects invalid templates', () => {
    expect(buildSurahAudioUrl('https://example.test/{surah}.mp3', 1)).toBeNull();
    expect(buildSurahAudioUrl(null, 1)).toBeNull();
  });
});

describe('isAllowedSurahAudioUrl', () => {
  it('checks protocol, credentials, port, fragment and host', () => {
    expect(isAllowedSurahAudioUrl(new URL('https://verses.quran.com/a.mp3'))).toBe(true);
    expect(isAllowedSurahAudioUrl(new URL('http://verses.quran.com/a.mp3'))).toBe(false);
    expect(isAllowedSurahAudioUrl(new URL('https://user@verses.quran.com/a.mp3'))).toBe(false);
    expect(isAllowedSurahAudioUrl(new URL('https://verses.quran.com:8443/a.mp3'))).toBe(false);
    expect(isAllowedSurahAudioUrl(new URL('https://verses.quran.com/a.mp3#x'))).toBe(false);
    expect(isAllowedSurahAudioUrl(new URL('https://evil.test/a.mp3'))).toBe(false);
  });
});
