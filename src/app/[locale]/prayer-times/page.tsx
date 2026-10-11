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

  const t = await getTranslations({ locale, namespace: 'prayerTimes' });

  return {
    title: t('title') || 'Prayer Times — Noor',
    description: t('description') || 'Accurate prayer times for your location.',
  };
}

export default async function PrayerTimesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();

  return <NoorAppWrapper locale={locale} initialView="prayer-times" />;
}