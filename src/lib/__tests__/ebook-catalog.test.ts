import { describe, expect, it } from 'vitest';
import {
  buildEbookWhere,
  ebookOrderBy,
  mergeCategoryFacets,
  mergeLanguageFacets,
  serializeEbook,
} from '@/lib/ebook-catalog';
import { buildEbookQueryString } from '@/lib/ebook-types';

const baseFilters = {
  search: '',
  category: null,
  language: null,
  featured: false,
};

describe('ebook catalog helpers', () => {
  it('builds case-insensitive search, category and featured clauses', () => {
    const where = buildEbookWhere({
      ...baseFilters,
      search: 'custom',
      category: 'Hadith',
      featured: true,
    });
    const json = JSON.stringify(where);

    expect(json).toContain('"contains":"custom"');
    expect(json).toContain('"mode":"insensitive"');
    expect(json).toContain('"equals":"Hadith"');
    expect(json).toContain('"featured":true');
  });

  it('maps language codes and legacy aliases into one OR clause', () => {
    const where = buildEbookWhere({ ...baseFilters, language: 'az' });
    const values = JSON.stringify(where);

    expect(values).toContain('"equals":"az"');
    expect(values).toContain('"equals":"azeri"');
    expect(values).toContain('"equals":"Azerbaijani"');
    expect(values).toContain('"equals":"Azərbaycan"');
  });

  it('treats "other" as everything outside the known languages', () => {
    const where = buildEbookWhere({ ...baseFilters, language: 'other' });
    const json = JSON.stringify(where);

    expect(json).toContain('"NOT"');
    expect(json).toContain('"OR"');
    expect(json).toContain('"equals":"English"');
    expect(json).not.toContain('"equals":"other"');
  });

  it('maps sorts to stable order clauses', () => {
    expect(ebookOrderBy('newest')).toEqual([
      { createdAt: 'desc' },
      { id: 'asc' },
    ]);
    expect(ebookOrderBy('title')).toEqual([{ title: 'asc' }, { id: 'asc' }]);
    expect(ebookOrderBy('downloads')).toEqual([
      { downloads: 'desc' },
      { createdAt: 'desc' },
      { id: 'asc' },
    ]);
  });

  it('serializes DB rows with public defaults', () => {
    const book = serializeEbook({
      id: 'book-1',
      title: 'Book',
      author: null,
      description: null,
      content: null,
      category: 'General',
      language: 'Azeri',
      pages: null,
      fileName: 'book.pdf',
      fileUrl: '/books/book.pdf',
      fileSize: 10,
      mimeType: 'application/pdf',
      coverUrl: null,
      featured: false,
      downloads: 0,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    expect(book).toMatchObject({
      author: '',
      description: '',
      content: '',
      category: 'General',
      language: 'Azeri',
      languageCode: 'az',
      pages: 0,
      downloads: 0,
      mimeType: 'application/pdf',
      isFeatured: false,
      hasContent: false,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('merges category case variants and language aliases', () => {
    expect(
      mergeCategoryFacets([
        { category: 'Hadith', _count: { _all: 2 } },
        { category: ' hadith ', _count: { _all: 3 } },
        { category: 'Fiqh', _count: { _all: 1 } },
      ])
    ).toEqual([
      { name: 'Fiqh', count: 1 },
      { name: 'Hadith', count: 5 },
    ]);

    const languages = mergeLanguageFacets([
      { language: 'English', _count: { _all: 2 } },
      { language: 'en', _count: { _all: 1 } },
      { language: 'Azeri', _count: { _all: 3 } },
    ]);
    expect(languages.find((language) => language.code === 'en')?.count).toBe(3);
    expect(languages.find((language) => language.code === 'az')?.count).toBe(3);
    expect(languages[0].code).toBe('en');
  });

  it('builds client query strings with trimmed filters and pagination', () => {
    expect(
      buildEbookQueryString(
        {
          search: '  dua ',
          category: 'Hadith',
          language: 'All',
          sort: 'title',
        },
        24
      )
    ).toBe('search=dua&category=Hadith&sort=title&offset=24');
  });
});
