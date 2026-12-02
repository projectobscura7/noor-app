import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import FAQClient from './FAQClient';
import { getFAQsPage, getAllTags } from '@/lib/cms';

const POSTS_PER_PAGE = 9;

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const t = await getTranslations({ locale, namespace: 'faq' });
  
  return {
    title: t('title') || 'FAQ — Noor',
    description: t('description') || 'Frequently asked questions about Noor.',
  };
}

export default async function FAQPage({ 
  params, 
  searchParams 
}: { 
  params: Promise<{ locale: string }>; 
  searchParams: Promise<{ page?: string; tag?: string; search?: string }>; 
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const sParams = await searchParams;
  const page = Math.max(1, parseInt(sParams.page || '1', 10) || 1);
  const tag = sParams.tag;
  const search = sParams.search;

  const [{ items: posts, total }, allTags] = await Promise.all([
    getFAQsPage({
      tag,
      search,
      skip: (page - 1) * POSTS_PER_PAGE,
      take: POSTS_PER_PAGE,
    }),
    getAllTags(),
  ]);

  const totalPages = Math.ceil(total / POSTS_PER_PAGE);

  return (
    <FAQClient
      locale={locale}
      posts={posts}
      allTags={allTags}
      currentPage={page}
      totalPages={totalPages}
      currentTag={tag}
      currentSearch={search}
      baseUrl={`/${locale}/faq`}
    />
  );
}