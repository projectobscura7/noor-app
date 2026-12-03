import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { NextRequest } from 'next/server';

vi.mock('@/lib/db', async () => {
  const { createDbMock } = await import('./test-db-mock');
  return createDbMock();
});

vi.mock('@/lib/rate-limit', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/rate-limit')>();
  return { ...actual, checkRateLimit: vi.fn(async () => true) };
});

import { db, isDbAvailable } from '@/lib/db';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  deleteDhikrMedia,
  inspectDhikrMediaFile,
  resolveDhikrMediaPath,
  storeDhikrMedia,
} from '@/lib/dhikr-media';
import { GET } from '@/app/api/dhikr/media/[id]/route';

const model = db.dhikrContent as any;
let root = '';

beforeEach(async () => {
  const parent = join(process.cwd(), '.tmp-test');
  await mkdir(parent, { recursive: true });
  root = await mkdtemp(join(parent, 'noor-dhikr-'));
  process.env.DHIKR_MEDIA_DIR = root;
  process.env.STORAGE_DRIVER = 'local';
  await writeFile(join(root, 'audio-test.mp3'), new Uint8Array([1, 2, 3, 4, 5, 6]));
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  model.findUnique.mockResolvedValue({
    id: 'content-1',
    published: true,
    mediaKey: 'audio-test.mp3',
    mimeType: 'audio/mpeg',
  });
});

afterEach(async () => {
  delete process.env.DHIKR_MEDIA_DIR;
  delete process.env.STORAGE_DRIVER;
  await rm(root, { recursive: true, force: true });
});

function call(headers: Record<string, string> = {}) {
  return GET(
    new NextRequest('http://localhost:3000/api/dhikr/media/content-1', { headers }),
    { params: Promise.resolve({ id: 'content-1' }) }
  );
}

describe('dhikr media storage', () => {
  it('derives the MIME type and writes/deletes a durable local file', async () => {
    const file = new File([new Uint8Array([1, 2, 3])], 'clip.mp3', {
      type: 'application/octet-stream',
    });
    expect(inspectDhikrMediaFile('audio', file)).toEqual({
      extension: '.mp3',
      mimeType: 'audio/mpeg',
    });
    expect(() =>
      inspectDhikrMediaFile('audio', new File([new Uint8Array([1])], 'clip.exe'))
    ).toThrow();

    const stored = await storeDhikrMedia('audio', file);
    expect(stored.mediaKey).toMatch(/^audio\/audio-/);
    expect(stored.mimeType).toBe('audio/mpeg');
    expect(stored.mediaSize).toBe(3);
    expect(resolveDhikrMediaPath(stored.mediaKey!)).toContain('audio');

    expect(await deleteDhikrMedia(stored)).toBe(true);
  });
});

describe('dhikr media route', () => {
  it('streams a full file with range headers', async () => {
    const response = await call();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('audio/mpeg');
    expect(response.headers.get('accept-ranges')).toBe('bytes');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([1, 2, 3, 4, 5, 6])
    );
  });

  it('supports a byte range and rejects an invalid one', async () => {
    const partial = await call({ range: 'bytes=1-3' });
    expect(partial.status).toBe(206);
    expect(partial.headers.get('content-range')).toBe('bytes 1-3/6');
    expect(new Uint8Array(await partial.arrayBuffer())).toEqual(new Uint8Array([2, 3, 4]));

    const invalid = await call({ range: 'bytes=99-100' });
    expect(invalid.status).toBe(416);
  });

  it('returns 404 for a row without a managed media key', async () => {
    model.findUnique.mockResolvedValue({
      id: 'content-1',
      published: true,
      mediaKey: null,
      mimeType: null,
    });
    expect((await call()).status).toBe(404);
  });

  it('rate limits media requests', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    expect((await call()).status).toBe(429);
  });
});
