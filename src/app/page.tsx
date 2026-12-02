import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';

export const viewport: Viewport = {
  themeColor: '#059669',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  title: {
    default: 'Noor — Your Complete Islamic Companion',
    template: '%s | Noor',
  },
  description: 'Prayer times, Quran reading, dhikr counter, Qibla compass, Hijri calendar, and curated Islamic library — all in one beautifully crafted free app.',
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
    locale: 'en_US',
    url: 'https://noor.app',
    siteName: 'Noor',
    title: 'Noor — Your Complete Islamic Companion',
    description: 'Prayer times, Quran reading, dhikr counter, Qibla compass, Hijri calendar, and curated Islamic library — all in one beautifully crafted free app.',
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
    title: 'Noor — Your Complete Islamic Companion',
    description: 'Prayer times, Quran, Dhikr, Qibla, and Islamic ebooks — all in one beautiful free app.',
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

/**
 * The proxy already redirects `/` to `/en` (localePrefix: 'always'). Keep this
 * as a fallback redirect so the page can be statically generated without a
 * second, provider-less English landing render.
 */
export default function Page() {
  redirect('/en');
}