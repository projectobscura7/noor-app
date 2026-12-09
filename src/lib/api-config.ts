/**
 * Dynamic API Configuration
 *
 * All external API endpoints are configurable via environment variables.
 * Change any URL without touching source code — just set the env var.
 *
 * Client-safe vars use NEXT_PUBLIC_ prefix.
 */

// ── Quran API (alquran.cloud) ──────────────────────────────────────
export const QURAN_API_BASE =
  process.env.NEXT_PUBLIC_QURAN_API_BASE ||
  process.env.QURAN_API_BASE ||
  'https://api.alquran.cloud/v1';

// ── Quran.com API v4 (word-by-word translations) ───────────────────
// Server-only: the client always goes through /api/quran/wordbyword.
export const QURAN_COM_API_BASE =
  process.env.QURAN_COM_API_BASE ||
  'https://api.quran.com/api/v4';

// ── Audio CDN (islamic.network) — quality appended per reciter ─────
export const AUDIO_CDN_BASE =
  process.env.NEXT_PUBLIC_AUDIO_CDN_BASE ||
  process.env.AUDIO_CDN_BASE ||
  'https://cdn.islamic.network/quran/audio';

// ── Prayer Times API (aladhan.com) ─────────────────────────────────
export const PRAYER_API_URL =
  process.env.PRAYER_API_URL ||
  'https://api.aladhan.com/v1';

// ── EveryAyah.com (per-ayah MP3s) ──────────────────────────────────
export const EVERYAYAH_BASE =
  process.env.EVERYAYAH_BASE ||
  'https://everyayah.com/data';

// ── Fallback per-ayah sources ──────────────────────────────────────
// everyayah.com sits behind a Bunny CDN network that is unreachable from
// some regions. These mirrors/sources keep all reciters downloadable.
export const VERSES_AUDIO_BASE =
  process.env.VERSES_AUDIO_BASE ||
  'https://verses.quran.com';

export const TQP_AUDIO_BASE =
  process.env.TQP_AUDIO_BASE ||
  'https://the-quran-project.github.io/Quran-Audio';

/** Internet Archive (per-surah everyayah mirror items + storage nodes). */
export const ARCHIVE_BASE =
  process.env.ARCHIVE_BASE ||
  'https://archive.org';

// ── Geocoding API (nominatim) ──────────────────────────────────────
export const GEOCODE_BASE =
  process.env.NEXT_PUBLIC_GEOCODE_BASE ||
  process.env.GEOCODE_BASE ||
  'https://nominatim.openstreetmap.org';
