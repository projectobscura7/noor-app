import { buildSitemapEntries, renderSitemapXml } from '@/lib/sitemap';

// Rebuild hourly so newly published blog posts appear without a deploy.
export const revalidate = 3600;

export async function GET() {
  const entries = await buildSitemapEntries();
  return new Response(renderSitemapXml(entries), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
