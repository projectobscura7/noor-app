import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import { getTranslations } from '@/i18n/server';
import NoorAppWrapper from '@/components/noor/NoorAppWrapper';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  const t = await getTranslations({ locale, namespace: 'qibla' });

  return {
    title: t('title') || 'Qibla — Noor',
    description: t('description') || 'Find the Qibla direction.',
  };
}

export default async function QiblaPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  return <NoorAppWrapper locale={locale} initialView="qibla" />;
}