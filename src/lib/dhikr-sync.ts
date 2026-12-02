/**
 * Pure reconciliation helpers for dhikr-session sync.
 *
 * Sessions are immutable completion events, so merging is a set union keyed by
 * the client-generated `clientId`. Server rows written before that column
 * existed have no clientId and are imported under a `server:<id>` key so they
 * are never re-uploaded. Local rows that the server does not know about are
 * returned in `toUpload`.
 */

export interface DhikrSessionEntry {
  id: string;
  clientId: string;
  type: string;
  count: number;
  target: number;
  date: string;
  createdAt: string;
  synced: boolean;
}

export interface RemoteDhikrSession {
  id: string;
  clientId: string | null;
  type: string;
  count: number;
  target: number;
  date: string;
  createdAt: string;
}

export function remoteDhikrKey(row: RemoteDhikrSession): string {
  return row.clientId ?? `server:${row.id}`;
}

export function mergeDhikrSessions(
  local: DhikrSessionEntry[],
  remote: RemoteDhikrSession[]
): { sessions: DhikrSessionEntry[]; toUpload: DhikrSessionEntry[] } {
  const byKey = new Map<string, DhikrSessionEntry>();
  for (const entry of local) byKey.set(entry.clientId, entry);

  for (const row of remote) {
    const key = remoteDhikrKey(row);
    const existing = byKey.get(key);
    if (existing) {
      byKey.set(key, { ...existing, synced: true });
    } else {
      byKey.set(key, {
        id: key,
        clientId: key,
        type: row.type,
        count: row.count,
        target: row.target,
        date: row.date,
        createdAt: row.createdAt,
        synced: true,
      });
    }
  }

  const sessions = [...byKey.values()].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  return { sessions, toUpload: sessions.filter((entry) => !entry.synced) };
}
