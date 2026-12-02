import { describe, expect, it } from 'vitest';
import {
  mergePrayerLogs,
  toPrayerLogEntry,
  type PrayerLogEntry,
  type RemotePrayerLog,
} from '@/lib/prayer-log-sync';

function local(overrides: Partial<PrayerLogEntry> = {}): PrayerLogEntry {
  return {
    id: 'local-2026-12-01',
    date: '2026-12-01',
    fajr: true,
    dhuhr: false,
    asr: false,
    maghrib: false,
    isha: false,
    sunnah: 0,
    quranPages: 0,
    notes: '',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

function remote(overrides: Partial<RemotePrayerLog> = {}): RemotePrayerLog {
  return {
    id: 'remote-1',
    date: '2026-12-01',
    fajr: false,
    dhuhr: true,
    asr: false,
    maghrib: false,
    isha: false,
    sunnah: 2,
    quranPages: 4,
    notes: 'server note',
    updatedAt: '2026-12-01T09:00:00.000Z',
    ...overrides,
  };
}

describe('toPrayerLogEntry', () => {
  it('fills details that predate the extended columns', () => {
    const entry = toPrayerLogEntry({
      id: 'r1',
      date: '2026-12-01',
      fajr: true,
      dhuhr: false,
      asr: false,
      maghrib: false,
      isha: false,
      updatedAt: '2026-12-01T09:00:00.000Z',
    });

    expect(entry).toMatchObject({ sunnah: 0, quranPages: 0, notes: '' });
  });
});

describe('mergePrayerLogs', () => {
  it('adds server-only days, including their details', () => {
    const { logs, toUpload } = mergePrayerLogs([], [remote()], new Set());

    expect(toUpload).toEqual([]);
    expect(logs).toEqual([
      expect.objectContaining({
        id: 'remote-1',
        date: '2026-12-01',
        dhuhr: true,
        sunnah: 2,
        quranPages: 4,
        notes: 'server note',
      }),
    ]);
  });

  it('keeps local-only days and queues every one of them for upload', () => {
    const first = local({ date: '2026-11-30' });
    const second = local({ date: '2026-11-29' });

    const { logs, toUpload } = mergePrayerLogs([first, second], [], new Set());

    expect(logs).toHaveLength(2);
    expect(toUpload).toEqual(['2026-11-29', '2026-11-30']);
  });

  it('lets a dirty local day win even when the server copy is newer', () => {
    const entry = local({ updatedAt: '2026-12-01T08:00:00.000Z', notes: 'offline edit' });
    const row = remote({ updatedAt: '2026-12-01T12:00:00.000Z' });

    const { logs, toUpload } = mergePrayerLogs([entry], [row], new Set(['2026-12-01']));

    expect(toUpload).toEqual(['2026-12-01']);
    expect(logs[0]).toMatchObject({ notes: 'offline edit', updatedAt: entry.updatedAt });
  });

  it('lets a newer server day replace a clean local copy', () => {
    const entry = local({ updatedAt: '2026-12-01T08:00:00.000Z' });
    const row = remote({ updatedAt: '2026-12-01T12:00:00.000Z' });

    const { logs, toUpload } = mergePrayerLogs([entry], [row], new Set());

    expect(toUpload).toEqual([]);
    expect(logs[0]).toMatchObject({ id: 'remote-1', dhuhr: true, updatedAt: row.updatedAt });
  });

  it('keeps the local copy on an equal timestamp', () => {
    const entry = local();
    const row = remote({ updatedAt: entry.updatedAt });

    const { logs, toUpload } = mergePrayerLogs([entry], [row], new Set());

    expect(toUpload).toEqual(['2026-12-01']);
    expect(logs[0].id).toBe(entry.id);
  });

  it('treats an unparseable local timestamp as older than the server', () => {
    const entry = local({ updatedAt: 'not-a-date' });
    const row = remote({ updatedAt: '2026-12-01T09:00:00.000Z' });

    const { logs, toUpload } = mergePrayerLogs([entry], [row], new Set());

    expect(toUpload).toEqual([]);
    expect(logs[0].id).toBe('remote-1');
  });

  it('merges a mixed local/server set and sorts newest first', () => {
    const localOld = local({ date: '2026-11-28', updatedAt: '2026-11-28T10:00:00.000Z' });
    const localDirty = local({ date: '2026-12-01', updatedAt: '2026-12-01T08:00:00.000Z' });
    const remoteOnly = remote({ id: 'remote-2', date: '2026-11-30' });

    const { logs, toUpload } = mergePrayerLogs(
      [localOld, localDirty],
      [remoteOnly],
      new Set(['2026-12-01'])
    );

    expect(logs.map((entry) => entry.date)).toEqual(['2026-12-01', '2026-11-30', '2026-11-28']);
    expect(toUpload).toEqual(['2026-11-28', '2026-12-01']);
  });

  it('returns empty results for empty inputs', () => {
    expect(mergePrayerLogs([], [], new Set())).toEqual({ logs: [], toUpload: [] });
  });
});
