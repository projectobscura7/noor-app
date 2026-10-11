import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import KnowledgeHubClient from './KnowledgeHubClient';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  const t = await getTranslations({ locale, namespace: 'knowledgeHub' });
  
  return {
    title: t('title') || 'Knowledge Hub — Noor',
    description: t('description') || 'Comprehensive guides, FAQs, and tutorials to help you make the most of Noor.',
  };
}

export default async function KnowledgeHubPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  
  // Import the messages directly for the knowledgeHub namespace
  const messages = (await import(`../../../messages/${locale}.json`)).default;
  
  return <KnowledgeHubClient locale={locale} knowledgeHub={messages.knowledgeHub} />;
}