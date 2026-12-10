import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  findMany: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock('@/lib/db', () => ({
  getDb: () => ({ blogPost: { findMany: h.findMany } }),
}));

import { buildSitemapEntries, renderRobotsTxt, renderSitemapXml } from '@/lib/sitemap';

beforeEach(() => {
  h.findMany.mockReset().mockResolvedValue([]);
});

describe('buildSitemapEntries', () => {
  it('lists every public route in every locale with alternates', async () => {
    const entries = await buildSitemapEntries('https://noor.app');
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://noor.app/en');
    expect(urls).toContain('https://noor.app/en/zakat');
    expect(urls).toContain('https://noor.app/ru/закят');
    expect(urls).toContain('https://noor.app/ar/الزكاة');
    expect(urls).toContain('https://noor.app/ru/куран');
    expect(urls).toContain('https://noor.app/ar/القرآن');

    const zakat = entries.find((entry) => entry.url === 'https://noor.app/en/zakat');
    expect(zakat?.languages).toEqual({
      en: 'https://noor.app/en/zakat',
      ru: 'https://noor.app/ru/закят',
      ar: 'https://noor.app/ar/الزكاة',
    });

    // Private surfaces never enter the sitemap.
    expect(urls.some((url) => url.includes('/admin'))).toBe(false);
    expect(urls.some((url) => url.includes('/login'))).toBe(false);
    expect(urls.some((url) => url.includes('/account'))).toBe(false);
  });

  it('adds published blog posts with localized paths and lastmod', async () => {
    h.findMany.mockResolvedValue([
      { slug: 'hello-world', updatedAt: new Date('2026-12-01T00:00:00Z') },
    ]);

    const entries = await buildSitemapEntries('https://noor.app');
    const urls = entries.map((entry) => entry.url);

    expect(urls).toContain('https://noor.app/en/blog/hello-world');
    expect(urls).toContain('https://noor.app/ru/блог/hello-world');
    expect(urls).toContain('https://noor.app/ar/المدونة/hello-world');

    const post = entries.find((entry) => entry.url === 'https://noor.app/en/blog/hello-world');
    expect(post?.lastModified?.toISOString()).toBe('2026-12-01T00:00:00.000Z');
  });

  it('still returns the static routes when the database is unavailable', async () => {
    h.findMany.mockRejectedValue(new Error('offline'));

    const entries = await buildSitemapEntries('https://noor.app');
    expect(entries.length).toBe(PUBLIC_PATH_COUNT);
    expect(entries.every((entry) => !entry.url.includes('/blog/hello-world'))).toBe(true);
  });
});

const PUBLIC_PATH_COUNT =
  // Three locales per public route; keep in sync with src/lib/sitemap.ts.
  16 * 3;

describe('renderSitemapXml', () => {
  it('renders an XML document with hreflang alternates', async () => {
    const xml = renderSitemapXml(await buildSitemapEntries('https://noor.app'));

    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"');
    expect(xml).toContain('<loc>https://noor.app/en/zakat</loc>');
    expect(xml).toContain('hreflang="ar"');
    expect(xml).toContain('href="https://noor.app/ar/الزكاة"');
  });

  it('escapes XML metacharacters', () => {
    const xml = renderSitemapXml([
      {
        url: 'https://x.test/a&b<c>"d\'',
        changeFrequency: 'monthly',
        priority: 0.6,
        languages: {},
      },
    ]);
    expect(xml).toContain('https://x.test/a&amp;b&lt;c&gt;&quot;d&apos;');
  });
});

describe('renderRobotsTxt', () => {
  it('disallows the private surfaces and points at the sitemap', () => {
    const txt = renderRobotsTxt('https://noor.app');
    expect(txt).toContain('Disallow: /api/');
    expect(txt).toContain('Disallow: /admin');
    expect(txt).toContain('Disallow: /*/admin');
    expect(txt).toContain('Disallow: /*/account');
    expect(txt).toContain('Sitemap: https://noor.app/sitemap.xml');
    expect(txt).toContain('Host: https://noor.app');
  });
});
