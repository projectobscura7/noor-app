/**
 * Audio upstream mapping tests — the shared resolver used by the per-ayah
 * proxies and the surah bundle endpoint. Guards the failure modes that break
 * downloads silently: a wrong ayah→absolute mapping, a folder reciter losing
 * its everyayah fallback, and the mirror chain that keeps reciters working
 * where everyayah's CDN is unreachable.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  EVERYAYAH_ARCHIVE,
  EVERYAYAH_TO_ISLAMIC,
  getAbsoluteAyahNumber,
  getArchiveRedirectUrl,
  getAudioUpstreamUrls,
  getAyahCount,
  getCachedArchiveBase,
  getEveryayahUpstreamUrls,
  getSurahAndAyah,
  isKnownReciter,
  resolveArchiveBase,
} from '@/lib/audio-upstreams';
import {
  ARCHIVE_BASE,
  AUDIO_CDN_BASE,
  EVERYAYAH_BASE,
  TQP_AUDIO_BASE,
  VERSES_AUDIO_BASE,
} from '@/lib/api-config';

afterEach(() => {
  vi.unstubAllGlobals();
});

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

  it('orders CDN → reachable mirrors → everyayah for a folder reciter', () => {
    const urls = getAudioUpstreamUrls('Alafasy', 8); // Al-Baqara 1
    expect(urls[0]).toBe(`${AUDIO_CDN_BASE}/128/ar.alafasy/8.mp3`);
    expect(urls).toContain(`${VERSES_AUDIO_BASE}/Alafasy/mp3/002001.mp3`);
    expect(urls).toContain(`${TQP_AUDIO_BASE}/Data/1/2_1.mp3`);
    expect(urls).toContain(`${ARCHIVE_BASE}/download/quran_Alafasy_64kbps_002/001.mp3`);
    expect(urls[urls.length - 1]).toBe(`${EVERYAYAH_BASE}/Alafasy_128kbps/002001.mp3`);
  });

  it('gives CDN-less reciters archive + everyayah fallbacks', () => {
    // Husary Muallim has no CDN twin.
    expect(EVERYAYAH_TO_ISLAMIC['Husary_Muallim_128kbps']).toBeUndefined();
    const urls = getAudioUpstreamUrls('Husary_Muallim', 8);
    expect(urls).toEqual([
      `${ARCHIVE_BASE}/download/quran_Husary_Muallim_128kbps_002/001.mp3`,
      `${EVERYAYAH_BASE}/Husary_Muallim_128kbps/002001.mp3`,
    ]);
  });

  it('uses verses.quran.com for Tunaiji before the archive', () => {
    const urls = getEveryayahUpstreamUrls('khalefa_al_tunaiji_64kbps', 1, 1);
    expect(urls[0]).toBe(`${VERSES_AUDIO_BASE}/Tunaiji/mp3/001001.mp3`);
    expect(urls).toContain(`${ARCHIVE_BASE}/download/quran_khalefa_al_tunaiji_64kbps_001/001.mp3`);
  });

  it('adds the Quran-Project mirror for Qatami and Dosari', () => {
    expect(getEveryayahUpstreamUrls('Nasser_Alqatami_128kbps', 92, 14)).toContain(
      `${TQP_AUDIO_BASE}/Data/3/92_14.mp3`
    );
    expect(getEveryayahUpstreamUrls('Yasser_Ad-Dussary_128kbps', 37, 146)).toContain(
      `${TQP_AUDIO_BASE}/Data/4/37_146.mp3`
    );
  });

  it('uses a resolved archive node before the redirect URL', () => {
    const archiveBase = 'https://ia600000.us.archive.org/1/items/quran_Fares_Abbad_64kbps_001';
    const urls = getEveryayahUpstreamUrls('Fares_Abbad_64kbps', 1, 1, { archiveBase });
    expect(urls[0]).toBe(`${archiveBase}/001.mp3`);
    expect(urls).toContain(`${ARCHIVE_BASE}/download/quran_Fares_Abbad_64kbps_001/001.mp3`);
  });

  it('includes the part-collection fallback for Johany (absolute file names)', () => {
    const urls = getEveryayahUpstreamUrls('Abdullaah_3awwaad_Al-Juhaynee_128kbps', 2, 148);
    expect(urls).toContain(
      `${ARCHIVE_BASE}/download/quran-everyayah-part-1/Abdullah%20Al-Johany/002148.mp3`
    );
  });

  it('uses the reciter quality for CDN reciters, honouring an override', () => {
    expect(getAudioUpstreamUrls('ar.alafasy', 1)[0]).toBe(
      `${AUDIO_CDN_BASE}/64/ar.alafasy/1.mp3`
    );
    expect(getAudioUpstreamUrls('ar.alafasy', 1, 128)[0]).toBe(
      `${AUDIO_CDN_BASE}/128/ar.alafasy/1.mp3`
    );
    const urls = getAudioUpstreamUrls('ar.alafasy', 1);
    expect(urls).toContain(`${VERSES_AUDIO_BASE}/Alafasy/mp3/001001.mp3`);
    expect(urls[urls.length - 1]).toBe(`${EVERYAYAH_BASE}/Alafasy_128kbps/001001.mp3`);
  });
});

describe('archive helpers', () => {
  it('builds per-surah redirect URLs only for mapped folders', () => {
    expect(getArchiveRedirectUrl('Fares_Abbad_64kbps', 2, 255)).toBe(
      `${ARCHIVE_BASE}/download/quran_Fares_Abbad_64kbps_002/255.mp3`
    );
    expect(EVERYAYAH_ARCHIVE['Fares_Abbad_64kbps']).toBe('Fares_Abbad_64kbps');
    expect(getArchiveRedirectUrl('Minshawy_Murattal_128kbps', 2, 255)).toBeNull();
  });

  it('resolves and memoizes the archive storage node', async () => {
    const metadataUrl = `${ARCHIVE_BASE}/metadata/quran_Fares_Abbad_64kbps_009`;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input) === metadataUrl) {
        return new Response(
          JSON.stringify({
            server: 'ia600000.us.archive.org',
            dir: '/1/items/quran_Fares_Abbad_64kbps_009',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('not found', { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);

    expect(getCachedArchiveBase('Fares_Abbad_64kbps', 9)).toBeNull();
    const base = await resolveArchiveBase('Fares_Abbad_64kbps', 9);
    expect(base).toBe(
      'https://ia600000.us.archive.org/1/items/quran_Fares_Abbad_64kbps_009'
    );
    expect(getCachedArchiveBase('Fares_Abbad_64kbps', 9)).toBe(base);

    // Second call is served from the memoized node.
    await resolveArchiveBase('Fares_Abbad_64kbps', 9);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns null for folders without an archive collection', async () => {
    await expect(resolveArchiveBase('Minshawy_Murattal_128kbps', 2)).resolves.toBeNull();
    expect(getCachedArchiveBase('Minshawy_Murattal_128kbps', 2)).toBeNull();
  });
});
