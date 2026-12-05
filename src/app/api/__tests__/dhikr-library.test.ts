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
    featured: false,
    featuredOrder: null,
    sortOrder: 0,
    createdAt: new Date(),
    updatedAt: new Date(),
    collections: [],
    ...overrides,
  };
}

beforeEach(() => {
  vi.mocked(isDbAvailable).mockResolvedValue(true);
  vi.mocked(checkRateLimit).mockResolvedValue(true);
  (db.dhikrCollection as any).findMany.mockResolvedValue([]);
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
    expect(body.audio[0].mediaUrl).toMatch(
      /^\/api\/dhikr\/media\/content-1\?v=\d+$/
    );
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

  it('returns featured entries and collection summaries', async () => {
    const featuredRow = row({ id: 'featured-1', featured: true, featuredOrder: 1 });
    model.findMany.mockImplementation(async ({ where }: { where: { type?: string; featured?: boolean } }) => {
      if (where.featured) return [featuredRow];
      return where.type === 'audio' ? [row()] : [];
    });
    (db.dhikrCollection as any).findMany.mockResolvedValue([
      { id: 'c1', name: 'Morning', _count: { items: 2 } },
    ]);

    const response = await GET(new NextRequest('http://localhost:3000/api/dhikr/library'));
    const body = (await response.json()) as {
      featured: Array<{ id: string; featured: boolean }>;
      collections: Array<{ id: string; name: string; itemCount: number }>;
    };

    expect(body.featured.map((item) => item.id)).toEqual(['featured-1']);
    expect(body.featured[0].featured).toBe(true);
    expect(body.collections).toEqual([
      { id: 'c1', name: 'Morning', itemCount: 2 },
    ]);
  });

  it('applies collection and featured filters to the content query', async () => {
    await GET(
      new NextRequest(
        'http://localhost:3000/api/dhikr/library?collection=c1&featured=1'
      )
    );
    expect(model.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          collections: { some: { id: 'c1' } },
          featured: true,
        }),
      })
    );
  });

  it('rejects an invalid collection filter', async () => {
    const response = await GET(
      new NextRequest('http://localhost:3000/api/dhikr/library?collection=bad%20id')
    );
    expect(response.status).toBe(400);
  });

  it('falls back to empty groups when a collection filter is active and the DB is down', async () => {
    vi.mocked(isDbAvailable).mockResolvedValue(false);
    const response = await GET(
      new NextRequest('http://localhost:3000/api/dhikr/library?collection=c1')
    );
    const body = (await response.json()) as { audio: unknown[]; source: string };
    expect(body.source).toBe('fallback');
    expect(body.audio).toEqual([]);
  });

  it('rate limits public reads', async () => {
    vi.mocked(checkRateLimit).mockResolvedValueOnce(false);
    const response = await GET(new NextRequest('http://localhost:3000/api/dhikr/library'));
    expect(response.status).toBe(429);
  });
});
