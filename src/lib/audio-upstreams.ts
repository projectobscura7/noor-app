/**
 * Server-safe helpers for building audio upstream URLs and mapping ayah
 * positions. Shared by the audio proxies, the surah-bundle endpoint, and the
 * client downloader (via the same data).
 */
import {
  ARCHIVE_BASE,
  AUDIO_CDN_BASE,
  EVERYAYAH_BASE,
  TQP_AUDIO_BASE,
  VERSES_AUDIO_BASE,
} from '@/lib/api-config';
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

/** cdn reciter id → legacy verses.quran.com folder (reachable fallback). */
export const ISLAMIC_TO_VERSES: Record<string, string> = {
  'ar.alafasy': 'Alafasy',
  'ar.abdulsamad': 'AbdulBaset/Mujawwad',
  'ar.minshawi': 'Minshawi/Murattal',
  'ar.abdurrahmaansudais': 'Sudais',
};

export const VALID_QUALITIES = [64, 128, 192] as const;

/**
 * everyayah folder → archive.org per-surah collection folder.
 *
 * everyayah.com sits behind a Bunny CDN range that some networks (including
 * ours) cannot reach at all. Archive.org hosts a per-ayah mirror of the
 * everyayah collection split as `quran_<folder>_<surah>/<ayah>.mp3`; this map
 * points each app reciter at the correct collection (the archive sometimes
 * uses a different bitrate than the everyayah folder name).
 */
export const EVERYAYAH_ARCHIVE: Record<string, string> = {
  'Alafasy_128kbps': 'Alafasy_64kbps',
  'Abdul_Basit_Mujawwad_128kbps': 'Abdul_Basit_Mujawwad_128kbps',
  'Abdul_Basit_Murattal_192kbps': 'Abdul_Basit_Murattal_64kbps',
  'Husary_128kbps': 'Husary_64kbps',
  'Husary_128kbps_Mujawwad': 'Husary_Mujawwad_64kbps',
  'Husary_Muallim_128kbps': 'Husary_Muallim_128kbps',
  'Minshawy_Mujawwad_192kbps': 'Minshawy_Mujawwad_64kbps',
  'ahmed_ibn_ali_al_ajamy_128kbps': 'ahmed_ibn_ali_al_ajamy_128kbps',
  'Abdurrahmaan_As-Sudais_192kbps': 'Abdurrahmaan_As-Sudais_64kbps',
  'Abdullah_Basfar_192kbps': 'Abdullah_Basfar_64kbps',
  'Muhammad_Ayyoub_128kbps': 'Muhammad_Ayyoub_64kbps',
  'Abu_Bakr_Ash-Shaatree_128kbps': 'Abu_Bakr_Ash-Shaatree_64kbps',
  'Nasser_Alqatami_128kbps': 'Nasser_Alqatami_128kbps',
  'MaherAlMuaiqly128kbps': 'Maher_AlMuaiqly_64kbps',
  'Saood_ash-Shuraym_128kbps': 'Saood_ash-Shuraym_64kbps',
  'Abdullaah_3awwaad_Al-Juhaynee_128kbps': 'Abdullaah_3awwaad_Al-Juhaynee_128kbps',
  'Ali_Jaber_64kbps': 'Ali_Jaber_64kbps',
  'Muhammad_Jibreel_128kbps': 'Muhammad_Jibreel_64kbps',
  'Fares_Abbad_64kbps': 'Fares_Abbad_64kbps',
  'Salaah_AbdulRahman_Bukhatir_128kbps': 'Salaah_AbdulRahman_Bukhatir_128kbps',
  'Yasser_Ad-Dussary_128kbps': 'Yasser_Ad-Dussary_128kbps',
  'Hani_Rifai_192kbps': 'Hani_Rifai_64kbps',
  'Hudhaify_128kbps': 'Hudhaify_64kbps',
  'Ibrahim_Akhdar_64kbps': 'Ibrahim_Akhdar_32kbps',
  'khalefa_al_tunaiji_64kbps': 'khalefa_al_tunaiji_64kbps',
  'Muhsin_Al_Qasim_192kbps': 'Muhsin_Al_Qasim_192kbps',
  'Salah_Al_Budair_128kbps': 'Salah_Al_Budair_128kbps',
  'Mohammad_al_Tablaway_128kbps': 'Mohammad_al_Tablaway_64kbps',
  'mahmoud_ali_al_banna_32kbps': 'mahmoud_ali_al_banna_32kbps',
  'Akram_AlAlaqimy_128kbps': 'Akram_AlAlaqimy_128kbps',
  'Yaser_Salamah_128kbps': 'Yaser_Salamah_128kbps',
  'Ahmed_Neana_128kbps': 'Ahmed_Neana_128kbps',
  'Sahl_Yassin_128kbps': 'Sahl_Yassin_128kbps',
  'Muhammad_AbdulKareem_128kbps': 'Muhammad_AbdulKareem_128kbps',
};

/**
 * Reciters whose complete set lives in the archive's original part items,
 * where files use 6-digit absolute ayah names (e.g. 002001.mp3).
 */
export const EVERYAYAH_ARCHIVE_ABSOLUTE: Record<
  string,
  { item: string; dir: string }
> = {
  'Abdullaah_3awwaad_Al-Juhaynee_128kbps': {
    item: 'quran-everyayah-part-1',
    dir: 'Abdullah Al-Johany',
  },
};

/** everyayah folder → legacy verses.quran.com folder (per-ayah MP3s). */
export const EVERYAYAH_VERSES: Record<string, string> = {
  'Alafasy_128kbps': 'Alafasy',
  'Abdul_Basit_Mujawwad_128kbps': 'AbdulBaset/Mujawwad',
  'Abdul_Basit_Murattal_192kbps': 'AbdulBaset/Murattal',
  'Abdurrahmaan_As-Sudais_192kbps': 'Sudais',
  'Abu_Bakr_Ash-Shaatree_128kbps': 'Shatri',
  'Hani_Rifai_192kbps': 'Rifai',
  'Minshawy_Mujawwad_192kbps': 'Minshawi/Mujawwad',
  'Minshawy_Murattal_128kbps': 'Minshawi/Murattal',
  'Saood_ash-Shuraym_128kbps': 'Shuraym',
  'khalefa_al_tunaiji_64kbps': 'Tunaiji',
};

/**
 * the-quran-project.github.io/Quran-Audio reciter numbers. This mirror is
 * complete for these five and reachable where everyayah's CDN is blocked.
 */
export const EVERYAYAH_TQP: Record<string, number> = {
  'Alafasy_128kbps': 1,
  'Abu_Bakr_Ash-Shaatree_128kbps': 2,
  'Nasser_Alqatami_128kbps': 3,
  'Yasser_Ad-Dussary_128kbps': 4,
  'Hani_Rifai_192kbps': 5,
};

function pad3(value: number): string {
  return String(value).padStart(3, '0');
}

export function getReciterFolder(reciterId: string): string | undefined {
  return reciters.find((r) => r.id === reciterId)?.folder;
}

export function hasCdnMapping(folder: string): boolean {
  return Boolean(EVERYAYAH_TO_ISLAMIC[folder]);
}

export function getArchiveItemName(archiveFolder: string, surah: number): string {
  return `quran_${archiveFolder}_${pad3(surah)}`;
}

export function getArchiveAyahFile(ayahInSurah: number): string {
  return `${pad3(ayahInSurah)}.mp3`;
}

/** archive.org/download URL (redirects to a storage node; slower). */
export function getArchiveRedirectUrl(
  folder: string,
  surah: number,
  ayahInSurah: number
): string | null {
  const archiveFolder = EVERYAYAH_ARCHIVE[folder];
  if (!archiveFolder) return null;
  return `${ARCHIVE_BASE}/download/${getArchiveItemName(archiveFolder, surah)}/${getArchiveAyahFile(
    ayahInSurah
  )}`;
}

// Archive downloads through archive.org/download take a redirect per request
// (~2-3 s). Resolving the item's storage node once per surah is ~3x faster.
const ARCHIVE_NODE_TTL_MS = 30 * 60 * 1000;
const ARCHIVE_NODE_FAILURE_TTL_MS = 2 * 60 * 1000;
const archiveNodeCache = new Map<string, { base: string | null; expires: number }>();
const archiveNodeInflight = new Map<string, Promise<string | null>>();

/** Synchronous read of a previously resolved node (never triggers a fetch). */
export function getCachedArchiveBase(
  folder: string,
  surah: number
): string | null {
  const archiveFolder = EVERYAYAH_ARCHIVE[folder];
  if (!archiveFolder) return null;
  const entry = archiveNodeCache.get(getArchiveItemName(archiveFolder, surah));
  if (!entry || entry.expires <= Date.now()) return null;
  return entry.base;
}

/** Resolve and memoize the archive storage-node base for a surah item. */
export async function resolveArchiveBase(
  folder: string,
  surah: number
): Promise<string | null> {
  const archiveFolder = EVERYAYAH_ARCHIVE[folder];
  if (!archiveFolder) return null;
  const item = getArchiveItemName(archiveFolder, surah);

  const cached = getCachedArchiveBase(folder, surah);
  if (cached !== null) return cached;
  const existing = archiveNodeCache.get(item);
  if (existing && existing.expires > Date.now()) return null; // negative cache

  const inFlight = archiveNodeInflight.get(item);
  if (inFlight) return inFlight;

  const promise = (async () => {
    try {
      const response = await fetch(`${ARCHIVE_BASE}/metadata/${item}`, {
        headers: { 'User-Agent': 'NoorApp/1.0' },
        cache: 'no-store',
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const meta = (await response.json()) as {
        server?: string;
        d1?: string;
        dir?: string;
      };
      const server = meta.server || meta.d1;
      if (typeof server !== 'string' || typeof meta.dir !== 'string') {
        throw new Error('Missing storage node');
      }
      const base = `https://${server}${meta.dir}`;
      archiveNodeCache.set(item, { base, expires: Date.now() + ARCHIVE_NODE_TTL_MS });
      return base;
    } catch {
      archiveNodeCache.set(item, {
        base: null,
        expires: Date.now() + ARCHIVE_NODE_FAILURE_TTL_MS,
      });
      return null;
    } finally {
      archiveNodeInflight.delete(item);
    }
  })();

  archiveNodeInflight.set(item, promise);
  return promise;
}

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

export interface AudioUpstreamOptions {
  /** Direct storage-node base for this surah's archive item, when resolved. */
  archiveBase?: string | null;
}

/**
 * Ordered upstream URLs for one ayah of an everyayah-folder reciter.
 * CDN first when available, then mirrors that are reachable where everyayah's
 * CDN is blocked, and the canonical everyayah source last.
 */
export function getEveryayahUpstreamUrls(
  folder: string,
  surahNumber: number,
  ayahInSurah: number,
  options: AudioUpstreamOptions = {}
): string[] {
  const urls: string[] = [];
  const absoluteAyah = getAbsoluteAyahNumber(surahNumber, ayahInSurah);
  const everyayahFile = `${pad3(surahNumber)}${pad3(ayahInSurah)}.mp3`;

  const cdn = EVERYAYAH_TO_ISLAMIC[folder];
  if (cdn) {
    for (const quality of cdn.qualities) {
      urls.push(`${AUDIO_CDN_BASE}/${quality}/${cdn.id}/${absoluteAyah}.mp3`);
    }
  }

  const verses = EVERYAYAH_VERSES[folder];
  if (verses) {
    urls.push(`${VERSES_AUDIO_BASE}/${verses}/mp3/${everyayahFile}`);
  }

  const tqp = EVERYAYAH_TQP[folder];
  if (tqp !== undefined) {
    urls.push(`${TQP_AUDIO_BASE}/Data/${tqp}/${surahNumber}_${ayahInSurah}.mp3`);
  }

  const archiveFolder = EVERYAYAH_ARCHIVE[folder];
  if (archiveFolder) {
    if (options.archiveBase) {
      urls.push(`${options.archiveBase}/${getArchiveAyahFile(ayahInSurah)}`);
    }
    urls.push(
      `${ARCHIVE_BASE}/download/${getArchiveItemName(
        archiveFolder,
        surahNumber
      )}/${getArchiveAyahFile(ayahInSurah)}`
    );
  }

  const absolute = EVERYAYAH_ARCHIVE_ABSOLUTE[folder];
  if (absolute) {
    urls.push(
      `${ARCHIVE_BASE}/download/${absolute.item}/${encodeURIComponent(
        absolute.dir
      )}/${everyayahFile}`
    );
  }

  urls.push(`${EVERYAYAH_BASE}/${folder}/${everyayahFile}`);
  return urls;
}

/**
 * Ordered upstream URLs for one absolute ayah. Empty when the reciter is
 * unknown.
 */
export function getAudioUpstreamUrls(
  reciterId: string,
  absoluteAyah: number,
  qualityOverride?: number,
  options: AudioUpstreamOptions = {}
): string[] {
  const reciter = reciters.find((r) => r.id === reciterId);
  if (!reciter) return [];

  const { surah, ayah } = getSurahAndAyah(absoluteAyah);

  if (reciter.folder) {
    return getEveryayahUpstreamUrls(reciter.folder, surah, ayah, options);
  }

  const quality = qualityOverride ?? reciter.quality ?? 128;
  const urls = [`${AUDIO_CDN_BASE}/${quality}/${reciterId}/${absoluteAyah}.mp3`];
  const versesFolder = ISLAMIC_TO_VERSES[reciterId];
  if (versesFolder) {
    urls.push(`${VERSES_AUDIO_BASE}/${versesFolder}/mp3/${pad3(surah)}${pad3(ayah)}.mp3`);
  }
  const everyayahFolder = ISLAMIC_TO_EVERYAYAH[reciterId];
  if (everyayahFolder) {
    urls.push(`${EVERYAYAH_BASE}/${everyayahFolder}/${pad3(surah)}${pad3(ayah)}.mp3`);
  }
  return urls;
}
