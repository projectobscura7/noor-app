import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  getDb: () => ({
    blogPost: { findMany: mocks.findMany, count: mocks.count },
    $queryRaw: mocks.queryRaw,
  }),
}));

import {
  getAllTags,
  getFAQsPage,
  getPublishedPostsPage,
} from '@/lib/cms';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.findMany.mockResolvedValue([]);
  mocks.count.mockResolvedValue(0);
  mocks.queryRaw.mockResolvedValue([]);
});

describe('CMS paginated queries', () => {
  it('fetches only the requested FAQ page (with content) and the total separately', async () => {
    mocks.findMany.mockResolvedValue([{ id: 'faq-1', content: '<p>Answer</p>' }]);
    mocks.count.mockResolvedValue(23);

    const page = await getFAQsPage({ tag: 'faq', skip: 9, take: 9 });

    expect(page.total).toBe(23);
    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 9,
        take: 9,
        where: expect.objectContaining({ status: 'PUBLISHED', tags: { has: 'faq' } }),
        select: expect.objectContaining({ content: true }),
      })
    );
    expect(mocks.count).toHaveBeenCalledTimes(1);
  });

  it('caps the page size and keeps list selects free of the HTML body', async () => {
    await getPublishedPostsPage({ take: 999 });

    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 100,
        select: expect.not.objectContaining({ content: true }),
      })
    );
  });

  it('aggregates distinct tags in SQL', async () => {
    mocks.queryRaw.mockResolvedValue([{ tag: 'aqeedah' }, { tag: 'fiqh' }]);

    await expect(getAllTags()).resolves.toEqual(['aqeedah', 'fiqh']);
    expect(mocks.queryRaw).toHaveBeenCalledTimes(1);
  });

  it('returns an empty page when the DB query fails', async () => {
    mocks.findMany.mockRejectedValue(new Error('db down'));

    await expect(getPublishedPostsPage()).resolves.toEqual({ items: [], total: 0 });
  });
});
