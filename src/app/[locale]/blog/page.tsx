import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import BlogIndexClient from './BlogIndexClient';
import { getPublishedPosts } from '@/app/blog/page';
import { getAllTags } from '@/app/blog/page';

const POSTS_PER_PAGE = 9;

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const t = await getTranslations({ locale, namespace: 'blog' });
  
  return {
    title: t('title') || 'Blog — Noor',
    description: t('description') || 'Latest articles, guides, and insights from the Noor team.',
  };
}

export default async function BlogIndexPage({ 
  params, 
  searchParams 
}: { 
  params: Promise<{ locale: string }>; 
  searchParams: Promise<{ page?: string; tag?: string; search?: string }>; 
}) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const sParams = await searchParams;
  const page = parseInt(sParams.page || '1', 10);
  const tag = sParams.tag;
  const search = sParams.search;
  
  const [allPosts, allTags] = await Promise.all([
    getPublishedPosts(tag, search),
    getAllTags(),
  ]);
  
  const totalPages = Math.ceil(allPosts.length / POSTS_PER_PAGE);
  const paginatedPosts = allPosts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);
  
  return (
    <BlogIndexClient 
      locale={locale}
      posts={paginatedPosts}
      allTags={allTags}
      currentPage={page}
      totalPages={totalPages}
      currentTag={tag}
      currentSearch={search}
      baseUrl={`/${locale}/blog`}
    />
  );
}