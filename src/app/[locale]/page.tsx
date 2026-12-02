import type { Metadata, Viewport } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { routing } from '@/i18n/routing';
import LandingPageClient from '@/app/LandingPageClient';
import { getAppUrl } from '@/lib/env';

export async function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations({ locale, namespace: 'seo' });

  return {
    title: {
      default: t('defaultTitle'),
      template: '%s | Noor',
    },
    description: t('defaultDescription'),
    keywords: [
      'prayer times',
      'quran',
      'dhikr',
      'tasbih',
      'qibla',
      'islamic app',
      'hijri calendar',
      'islamic ebooks',
      'qibla compass',
      'prayer notifications',
    ],
    authors: [{ name: 'Noor Team' }],
    creator: 'Noor',
    publisher: 'Noor',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    openGraph: {
      type: 'website',
      locale: locale === 'en' ? 'en_US' : `${locale}_${locale.toUpperCase()}`,
      url: `${getAppUrl()}/${locale}`,
      siteName: 'Noor',
      title: t('defaultTitle'),
      description: t('defaultDescription'),
      images: [
        {
          url: '/og-image.png',
          width: 1200,
          height: 630,
          alt: 'Noor Islamic Companion App Preview',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: t('defaultTitle'),
      description: t('defaultDescription'),
      images: ['/og-image.png'],
      creator: '@noor_app',
    },
    icons: {
      icon: [
        { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
      shortcut: '/icons/icon-192.png',
      apple: '/icons/icon-192.png',
    },
    manifest: '/manifest.json',
    appleWebApp: {
      capable: true,
      statusBarStyle: 'black-translucent',
      title: 'Noor',
    },
    formatDetection: {
      telephone: false,
    },
    category: 'lifestyle',
    verification: {
      google: 'google-site-verification-code',
    },
  };
}

const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!routing.locales.includes(locale as any)) notFound();
  setRequestLocale(locale);

  return <LandingPageClient locale={locale} />;
}