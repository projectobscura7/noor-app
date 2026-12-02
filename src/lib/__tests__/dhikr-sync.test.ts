import { describe, expect, it } from 'vitest';
import {
  mergeDhikrSessions,
  remoteDhikrKey,
  type DhikrSessionEntry,
  type RemoteDhikrSession,
} from '@/lib/dhikr-sync';

function local(overrides: Partial<DhikrSessionEntry> = {}): DhikrSessionEntry {
  return {
    id: 'dhikr-100',
    clientId: 'dhikr-100',
    type: 'subhanallah',
    count: 33,
    target: 33,
    date: '2026-12-02',
    createdAt: '2026-12-02T10:00:00.000Z',
    synced: false,
    ...overrides,
  };
}

function remote(overrides: Partial<RemoteDhikrSession> = {}): RemoteDhikrSession {
  return {
    id: 'server-1',
    clientId: 'dhikr-100',
    type: 'subhanallah',
    count: 33,
    target: 33,
    date: '2026-12-02',
    createdAt: '2026-12-02T10:05:00.000Z',
    ...overrides,
  };
}

describe('remoteDhikrKey', () => {
  it('prefers the client id and falls back to the server id for legacy rows', () => {
    expect(remoteDhikrKey(remote())).toBe('dhikr-100');
    expect(remoteDhikrKey(remote({ clientId: null }))).toBe('server:server-1');
  });
});

describe('mergeDhikrSessions', () => {
  it('imports server-only sessions as already synced', () => {
    const { sessions, toUpload } = mergeDhikrSessions([], [remote()]);

    expect(toUpload).toEqual([]);
    expect(sessions).toEqual([
      expect.objectContaining({
        id: 'dhikr-100',
        clientId: 'dhikr-100',
        type: 'subhanallah',
        count: 33,
        synced: true,
      }),
    ]);
  });

  it('imports legacy server rows under a server key and never re-uploads them', () => {
    const { sessions, toUpload } = mergeDhikrSessions([], [remote({ clientId: null })]);

    expect(toUpload).toEqual([]);
    expect(sessions[0]).toMatchObject({ id: 'server:server-1', synced: true });
  });

  it('marks a local session synced when the server knows its client id', () => {
    const { sessions, toUpload } = mergeDhikrSessions([local()], [remote()]);

    expect(toUpload).toEqual([]);
    expect(sessions[0]).toMatchObject({ clientId: 'dhikr-100', synced: true });
  });

  it('returns local-only sessions for upload', () => {
    const entry = local({ clientId: 'dhikr-200', id: 'dhikr-200' });

    const { sessions, toUpload } = mergeDhikrSessions([entry], []);

    expect(sessions).toHaveLength(1);
    expect(toUpload).toEqual([entry]);
  });

  it('does not upload sessions already marked synced', () => {
    const entry = local({ synced: true });

    const { toUpload } = mergeDhikrSessions([entry], []);

    expect(toUpload).toEqual([]);
  });

  it('keeps local data when matching a server row and sorts newest first', () => {
    const older = local({
      id: 'dhikr-50',
      clientId: 'dhikr-50',
      createdAt: '2026-12-01T09:00:00.000Z',
    });
    const matched = local({ type: 'astaghfirullah', count: 100, target: 100 });
    const serverOnly = remote({
      id: 'server-2',
      clientId: 'dhikr-300',
      date: '2026-12-02',
      createdAt: '2026-12-02T12:00:00.000Z',
    });

    const { sessions, toUpload } = mergeDhikrSessions([older, matched], [remote(), serverOnly]);

    expect(sessions.map((entry) => entry.clientId)).toEqual([
      'dhikr-300',
      'dhikr-100',
      'dhikr-50',
    ]);
    expect(sessions[1]).toMatchObject({ type: 'astaghfirullah', count: 100, synced: true });
    expect(toUpload.map((entry) => entry.clientId)).toEqual(['dhikr-50']);
  });

  it('returns empty results for empty inputs', () => {
    expect(mergeDhikrSessions([], [])).toEqual({ sessions: [], toUpload: [] });
  });
});
