/**
 * Server-safe helpers for building audio upstream URLs and mapping ayah
 * positions. Shared by the audio proxies, the surah-bundle endpoint, and the
 * client downloader (via the same data).
 */
import { AUDIO_CDN_BASE, EVERYAYAH_BASE } from '@/lib/api-config';
import { surahs, reciters } from '@/data/surahs';

/**
 * everyayah folder → cdn.islamic.network reciter + the bitrates that reciter
 * actually serves (a wrong bitrate 403s). Reciters without a CDN equivalent
 * are absent — everyayah is their only source.
 */
export const EVERYAYAH_TO_ISLAMIC: Record<string, { id: string; qualities: number[] }> = {
  'Alafasy_128kbps': { id: 'ar.alafasy', qualities: [128, 64] },
  'Abdul_Basit_Mujawwad_128kbps': { id: 'ar.abdulsamad', qualities: [64, 192] },
  'Abdul_Basit_Murattal_192kbps': { id: 'ar.abdulbasitmurattal', qualities: [192, 128, 64] },
  'Husary_128kbps': { id: 'ar.husary', qualities: [128, 64] },
  'Husary_128kbps_Mujawwad': { id: 'ar.husarymujawwad', qualities: [128, 64, 192] },
  'Minshawy_Mujawwad_192kbps': { id: 'ar.minshawimujawwad', qualities: [192, 128, 64] },
  'Minshawy_Murattal_128kbps': { id: 'ar.minshawi', qualities: [128, 64] },
  'ahmed_ibn_ali_al_ajamy_128kbps': { id: 'ar.ahmedajamy', qualities: [128, 64] },
  'Abdullah_Basfar_192kbps': { id: 'ar.abdullahbasfar', qualities: [192, 64] },
  // Note the hyphen — must stay quoted.
  'Abdurrahmaan_As-Sudais_192kbps': { id: 'ar.abdurrahmaansudais', qualities: [192, 64] },
  'Muhammad_Ayyoub_128kbps': { id: 'ar.muhammadayyoub', qualities: [128, 64] },
  'Abu_Bakr_Ash-Shaatree_128kbps': { id: 'ar.shaatree', qualities: [128, 64, 192] },
  'MaherAlMuaiqly128kbps': { id: 'ar.mahermuaiqly', qualities: [128, 64, 192] },
  'Saood_ash-Shuraym_128kbps': { id: 'ar.saoodshuraym', qualities: [128, 64, 192] },
  'Muhammad_Jibreel_128kbps': { id: 'ar.muhammadjibreel', qualities: [128, 64, 192] },
  'Hani_Rifai_192kbps': { id: 'ar.hanirifai', qualities: [192, 128, 64] },
  'Hudhaify_128kbps': { id: 'ar.hudhaify', qualities: [128, 64, 192] },
};

/** cdn id → everyayah folder (reverse map, first match wins). */
const ISLAMIC_TO_EVERYAYAH: Record<string, string> = Object.fromEntries(
  Object.entries(EVERYAYAH_TO_ISLAMIC).map(([folder, info]) => [info.id, folder])
);

export const VALID_QUALITIES = [64, 128, 192] as const;

export function getAyahCount(surahNumber: number): number {
  return surahs[surahNumber - 1]?.numberOfAyahs ?? 0;
}

/** 1-based absolute ayah index across the whole Quran (6236 total). */
export function getAbsoluteAyahNumber(surahNumber: number, ayahInSurah: number): number {
  let total = 0;
  for (let i = 0; i < surahNumber - 1; i++) total += surahs[i].numberOfAyahs;
  return total + ayahInSurah;
}

/** Inverse of getAbsoluteAyahNumber without importing the client audio cache. */
export function getSurahAndAyah(absoluteAyah: number): { surah: number; ayah: number } {
  let remaining = Math.max(1, absoluteAyah);
  for (const surah of surahs) {
    if (remaining <= surah.numberOfAyahs) {
      return { surah: surah.number, ayah: remaining };
    }
    remaining -= surah.numberOfAyahs;
  }
  return { surah: 114, ayah: getAyahCount(114) };
}

export function isKnownReciter(reciterId: string): boolean {
  return reciters.some((r) => r.id === reciterId);
}

/**
 * Ordered upstream URLs for one ayah. CDN first when the reciter exists there,
 * then everyayah. Empty when the reciter is unknown.
 */
export function getAudioUpstreamUrls(
  reciterId: string,
  absoluteAyah: number,
  qualityOverride?: number
): string[] {
  const reciter = reciters.find((r) => r.id === reciterId);
  if (!reciter) return [];

  const urls: string[] = [];
  const { surah, ayah } = getSurahAndAyah(absoluteAyah);
  const everyayahFile = `${String(surah).padStart(3, '0')}${String(ayah).padStart(3, '0')}.mp3`;

  if (reciter.folder) {
    const mapped = EVERYAYAH_TO_ISLAMIC[reciter.folder];
    if (mapped) {
      for (const quality of mapped.qualities) {
        urls.push(`${AUDIO_CDN_BASE}/${quality}/${mapped.id}/${absoluteAyah}.mp3`);
      }
    }
    urls.push(`${EVERYAYAH_BASE}/${reciter.folder}/${everyayahFile}`);
    return urls;
  }

  const quality = qualityOverride ?? reciter.quality ?? 128;
  urls.push(`${AUDIO_CDN_BASE}/${quality}/${reciterId}/${absoluteAyah}.mp3`);
  const everyayahFolder = ISLAMIC_TO_EVERYAYAH[reciterId];
  if (everyayahFolder) {
    urls.push(`${EVERYAYAH_BASE}/${everyayahFolder}/${everyayahFile}`);
  }
  return urls;
}
