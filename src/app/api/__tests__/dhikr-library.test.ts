import { beforeEach, describe, expect, it, vi } from 'vitest';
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
import { GET } from '@/app/api/dhikr/library/route';

const model = db.dhikrContent as any;

function row(overrides: Record<string, unknown> = {}) {
  return {
    id: 'content-1',
    seedKey: null,
    type: 'audio',
    title: 'SubhanAllah',
    description: null,
    language: 'ar',
    arabic: 'سُبْحَانَ اللَّهِ',
    transliteration: 'SubhanAllah',
    translation: 'Glory be to Allah',
    source: 'Sahih Muslim',
    body: null,
    mediaUrl: null,
    mediaKey: 'audio/test.mp3',
    mimeType: 'audio/mpeg',
    mediaSize: 3,
    searchText: 'subhanallah سبحان الله glory be to allah',
    published: true,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  model.findMany.mockImplementation(async ({ where }: { where: { type: string } }) =>
    where.type === 'audio' ? [row()] : []
  );
});

describe('public dhikr library', () => {
  it('groups published items and rewrites local media URLs', async () => {
    const response = await GET(new NextRequest('http://localhost:3000/api/dhikr/library'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      audio: Array<Record<string, unknown>>;
      video: unknown[];
      text: unknown[];
      source: string;
    };
    expect(body.source).toBe('database');
    expect(body.audio).toHaveLength(1);
    expect(body.audio[0]).not.toHaveProperty('mediaKey');
    expect(body.audio[0]).not.toHaveProperty('searchText');
    expect(body.audio[0].mediaUrl).toBe('/api/dhikr/media/content-1');
  });

  it('normalizes Arabic search and language filters', async () => {
    const response = await GET(
      new NextRequest(
        `http://localhost:3000/api/dhikr/library?q=${encodeURIComponent('سُبْحَانَ')}&language=ar`
      )
    );
    expect(response.status).toBe(200);
    expect(model.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          published: true,
          language: 'ar',
          searchText: { contains: 'سبحان' },
        }),
      })
    );
  });

  it('rejects an invalid language', async () => {
    const response = await GET(
      new NextRequest('http://localhost:3000/api/dhikr/library?language=fr')
    );
    expect(response.status).toBe(400);
  });

  it('falls back to the seven bundled audio entries when the DB is unavailable', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const response = await GET(new NextRequest('http://localhost:3000/api/dhikr/library'));
    const body = (await response.json()) as {
      audio: unknown[];
      video: unknown[];
      text: unknown[];
      source: string;
    };
    expect(body.source).toBe('fallback');
    expect(body.audio).toHaveLength(7);
    expect(body.video).toEqual([]);
    expect(body.text).toEqual([]);
  });

  it('rate limits public reads', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    const response = await GET(new NextRequest('http://localhost:3000/api/dhikr/library'));
    expect(response.status).toBe(429);
  });
});
