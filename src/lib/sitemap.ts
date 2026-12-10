/**
 * Sitemap and robots generation (pure helpers).
 *
 * Implemented as route handlers rather than Next metadata routes because the
 * metadata-route loader embeds the absolute file path in generated code, which
 * breaks a local Windows build when the project path contains an apostrophe.
 * The URLs are identical: `/sitemap.xml` and `/robots.txt`.
 */
import { getAppUrl } from './env';
import { getDb } from './db';
import { routing } from '@/i18n/routing';

export interface SitemapEntry {
  url: string;
  lastModified?: Date;
  changeFrequency: 'weekly' | 'monthly';
  priority: number;
  /** Localized alternates keyed by locale (hreflang). */
  languages: Record<string, string>;
}

type PathnameKey = keyof typeof routing.pathnames;

/** Public, indexable routes. Auth, account and admin pages are excluded. */
export const PUBLIC_PATHS = [
  '/',
  '/blog',
  '/guides',
  '/faq',
  '/tutorials',
  '/knowledge-hub',
  '/contact',
  '/terms',
  '/privacy',
  '/prayer-times',
  '/quran',
  '/dhikr',
  '/qibla',
  '/ebooks',
  '/calendar',
  '/zakat',
] as const satisfies readonly PathnameKey[];

function localizedSegment(key: PathnameKey, locale: string): string {
  const value = routing.pathnames[key];
  if (typeof value === 'string') return value;
  const paths = value as Record<string, string>;
  return paths[locale] ?? paths[routing.defaultLocale] ?? '/';
}

function localizedUrl(base: string, locale: string, segment: string): string {
  return `${base}/${locale}${segment === '/' ? '' : segment}`;
}

export function alternatesFor(base: string, key: PathnameKey): Record<string, string> {
  return Object.fromEntries(
    routing.locales.map((locale) => [
      locale,
      localizedUrl(base, locale, localizedSegment(key, locale)),
    ])
  );
}

/** Build sitemap entries. `base` is injectable for tests. */
export async function buildSitemapEntries(base = getAppUrl()): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];

  for (const key of PUBLIC_PATHS) {
    const languages = alternatesFor(base, key);
    for (const locale of routing.locales) {
      entries.push({
        url: languages[locale],
        changeFrequency: key === '/' || key === '/blog' ? 'weekly' : 'monthly',
        priority: key === '/' ? 1 : 0.7,
        languages,
      });
    }
  }

  try {
    const posts = await getDb().blogPost.findMany({
      where: { status: 'PUBLISHED' },
      select: { slug: true, updatedAt: true },
      orderBy: { updatedAt: 'desc' },
      take: 1000,
    });
    const blogKey: PathnameKey = '/blog/[slug]';
    for (const post of posts) {
      const slug = encodeURIComponent(post.slug);
      const languages = Object.fromEntries(
        routing.locales.map((locale) => [
          locale,
          localizedUrl(base, locale, localizedSegment(blogKey, locale).replace('[slug]', slug)),
        ])
      );
      for (const locale of routing.locales) {
        entries.push({
          url: languages[locale],
          lastModified: post.updatedAt,
          changeFrequency: 'monthly',
          priority: 0.6,
          languages,
        });
      }
    }
  } catch {
    // No database at build time (CI build job): static routes still ship.
  }

  return entries;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function renderSitemapXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const lines = [
        '  <url>',
        `    <loc>${escapeXml(entry.url)}</loc>`,
      ];
      if (entry.lastModified) {
        lines.push(`    <lastmod>${entry.lastModified.toISOString()}</lastmod>`);
      }
      lines.push(`    <changefreq>${entry.changeFrequency}</changefreq>`);
      lines.push(`    <priority>${entry.priority.toFixed(1)}</priority>`);
      for (const [lang, href] of Object.entries(entry.languages)) {
        lines.push(
          `    <xhtml:link rel="alternate" hreflang="${escapeXml(lang)}" href="${escapeXml(href)}"/>`
        );
      }
      lines.push('  </url>');
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export function renderRobotsTxt(base = getAppUrl()): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin',
    'Disallow: /*/admin',
    'Disallow: /*/account',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    `Host: ${base}`,
    '',
  ].join('\n');
}
