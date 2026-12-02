/**
 * Pure reconciliation helpers for prayer-log sync.
 *
 * The browser keeps the offline copy in `localStorage`; the server stores one
 * row per owner + day. Rows are matched by date. A local row wins when it is
 * dirty (changed on this device since the last sync) or at least as new as the
 * server row; otherwise the server row replaces it. Local-only rows are
 * returned in `toUpload` so the caller can push them.
 */

export const PRAYER_LOG_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

export type PrayerName = (typeof PRAYER_LOG_PRAYERS)[number];

export interface PrayerLogEntry {
  id: string;
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  sunnah: number;
  quranPages: number;
  notes: string;
  updatedAt: string;
}

export interface RemotePrayerLog {
  id: string;
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  sunnah?: number | null;
  quranPages?: number | null;
  notes?: string | null;
  updatedAt: string;
}

/** Normalises a server row, filling columns added after the first release. */
export function toPrayerLogEntry(row: RemotePrayerLog): PrayerLogEntry {
  return {
    id: row.id,
    date: row.date,
    fajr: !!row.fajr,
    dhuhr: !!row.dhuhr,
    asr: !!row.asr,
    maghrib: !!row.maghrib,
    isha: !!row.isha,
    sunnah: row.sunnah ?? 0,
    quranPages: row.quranPages ?? 0,
    notes: row.notes ?? '',
    updatedAt: row.updatedAt,
  };
}

export function mergePrayerLogs(
  local: PrayerLogEntry[],
  remote: RemotePrayerLog[],
  dirtyDates: ReadonlySet<string>
): { logs: PrayerLogEntry[]; toUpload: string[] } {
  const remoteByDate = new Map(remote.map((row) => [row.date, row]));
  const merged = new Map<string, PrayerLogEntry>();
  const toUpload = new Set<string>();

  for (const entry of local) {
    const row = remoteByDate.get(entry.date);
    if (!row) {
      merged.set(entry.date, entry);
      toUpload.add(entry.date);
      continue;
    }

    // Invalid/missing timestamps compare as epoch, so an older client entry
    // loses to a server row but a tie still keeps the local copy.
    const localTime = Date.parse(entry.updatedAt) || 0;
    const remoteTime = Date.parse(row.updatedAt) || 0;
    const localWins = dirtyDates.has(entry.date) || localTime >= remoteTime;

    if (localWins) {
      merged.set(entry.date, entry);
      toUpload.add(entry.date);
    } else {
      merged.set(entry.date, toPrayerLogEntry(row));
    }
  }

  for (const row of remote) {
    if (!merged.has(row.date)) merged.set(row.date, toPrayerLogEntry(row));
  }

  return {
    logs: [...merged.values()].sort((a, b) => b.date.localeCompare(a.date)),
    toUpload: [...toUpload].sort(),
  };
}
