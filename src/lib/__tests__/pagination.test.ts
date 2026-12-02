import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT, parsePagination } from '@/lib/pagination';

function params(query: string): URLSearchParams {
  return new URLSearchParams(query);
}

describe('parsePagination', () => {
  it('uses the default window when no query is supplied', () => {
    expect(parsePagination(params(''))).toEqual({ limit: DEFAULT_PAGE_LIMIT, offset: 0 });
  });

  it('honours explicit values and clamps the limit to the max', () => {
    expect(parsePagination(params('limit=10&offset=20'))).toEqual({ limit: 10, offset: 20 });
    expect(parsePagination(params(`limit=${MAX_PAGE_LIMIT + 500}`))).toEqual({
      limit: MAX_PAGE_LIMIT,
      offset: 0,
    });
  });

  it('ignores invalid, zero and negative values', () => {
    expect(parsePagination(params('limit=abc&offset=-5'))).toEqual({
      limit: DEFAULT_PAGE_LIMIT,
      offset: 0,
    });
    expect(parsePagination(params('limit=0&offset=abc'))).toEqual({
      limit: DEFAULT_PAGE_LIMIT,
      offset: 0,
    });
  });

  it('supports custom defaults', () => {
    expect(parsePagination(params(''), { defaultLimit: 25, maxLimit: 40 })).toEqual({
      limit: 25,
      offset: 0,
    });
    expect(parsePagination(params('limit=100'), { maxLimit: 40 })).toEqual({ limit: 40, offset: 0 });
  });
});
