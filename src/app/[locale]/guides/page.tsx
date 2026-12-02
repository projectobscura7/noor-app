import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import GuidesClient from './GuidesClient';
import { getGuidesPage, getAllTags } from '@/lib/cms';

const POSTS_PER_PAGE = 9;

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const t = await getTranslations({ locale, namespace: 'guides' });
  
  return {
    title: t('title') || 'Guides — Noor',
    description: t('description') || 'Step-by-step guides for using Noor effectively.',
  };
}

export default async function GuidesPage({ 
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
    getGuidesPage({
      tag,
      search,
      skip: (page - 1) * POSTS_PER_PAGE,
      take: POSTS_PER_PAGE,
    }),
    getAllTags(),
  ]);

  const totalPages = Math.ceil(total / POSTS_PER_PAGE);

  return (
    <GuidesClient
      locale={locale}
      posts={posts}
      allTags={allTags}
      currentPage={page}
      totalPages={totalPages}
      currentTag={tag}
      currentSearch={search}
      baseUrl={`/${locale}/guides`}
    />
  );
}