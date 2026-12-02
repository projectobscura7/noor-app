import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Amiri, Amiri_Quran } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { SessionProviderWrapper } from "@/components/auth/SessionProviderWrapper";
import { PwaRegister } from "@/components/pwa-register";
import { InstallPrompt } from "@/components/install-prompt";
import Script from "next/script";
import { HtmlDirSync } from "@/components/html-dir-sync";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { analyticsEnabled } from "@/lib/analytics-server";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { headers } from "next/headers";
import { getAppUrl } from "@/lib/env";
import { routing } from "@/i18n/routing";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const amiri = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic", "latin"],
  weight: ["400", "700"],
  // Quran fonts are only used inside the reader; do not preload them on every
  // marketing/prayer-times route.
  preload: false,
});

const amiriQuran = Amiri_Quran({
  weight: "400",
  subsets: ["arabic"],
  variable: "--font-amiri-quran",
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  // Allow pinch-zoom: the Quran reader and the 10px UI text need it.
  maximumScale: 5,
};

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: "Noor — Your Islamic Companion",
  description: "Prayer times, Quran, Dhikr counter, Qibla compass, and a curated Islamic ebook library — all in one beautiful app.",
  keywords: ["prayer times", "quran", "dhikr", "tasbih", "qibla", "islamic app", "hijri calendar", "islamic ebooks"],
  icons: {
    icon: "/icons/icon-192.png",
    shortcut: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Noor",
  },
  applicationName: "Noor",
  formatDetection: {
    telephone: false,
  },
  openGraph: {
    type: "website",
    title: "Noor — Your Islamic Companion",
    description: "Prayer times, Quran, Dhikr counter, Qibla compass, and Islamic ebooks — all in one beautiful app.",
    siteName: "Noor",
    images: [
      {
        url: "/icons/icon-512.png",
        width: 512,
        height: 512,
        type: "image/png",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "Noor — Your Islamic Companion",
    description: "Prayer times, Quran, Dhikr, Qibla, and Islamic ebooks — install as an app!",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // src/proxy.ts records the URL locale; set lang/dir server-side so crawlers,
  // no-JS clients and screen readers never receive an English shell for an
  // Arabic/Russian page. HtmlDirSync still syncs the in-app language on the
  // non-localized admin route.
  const requestHeaders = await headers();
  const headerLocale = requestHeaders.get("x-noor-locale");
  const locale =
    headerLocale && (routing.locales as readonly string[]).includes(headerLocale)
      ? headerLocale
      : routing.defaultLocale;
  const dir = locale === "ar" ? "rtl" : "ltr";
  const analyticsOn = await analyticsEnabled();
  return (
    <html lang={locale} dir={dir} data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-start-url" content="/en/prayer-times" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${amiri.variable} ${amiriQuran.variable} antialiased bg-background text-foreground`}
        suppressHydrationWarning
      >
        {/* Capture beforeinstallprompt before hydration — see public/install-capture.js.
            Must stay beforeInteractive so the event is never missed. */}
        <Script src="/install-capture.js" strategy="beforeInteractive" />
        {/* JSON-LD Structured Data for SEO. Kept in the server layout — a
            <script> inside a client component is never executed and causes a
            hydration warning. */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name: 'Noor',
              applicationCategory: 'LifestyleApplication',
              operatingSystem: 'Web, Android, iOS',
              description: 'Prayer times, Quran, Dhikr counter, Qibla compass, and a curated Islamic ebook library — all in one beautiful app.',
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: '4.8',
                ratingCount: '1250',
                bestRating: '5',
                worstRating: '1',
              },
              featureList: [
                'Accurate prayer times with adhan notifications',
                'Quran with multiple translations and audio',
                'Digital tasbih/dhikr counter',
                'Qibla compass with GPS',
                'Hijri calendar with Islamic events',
                'Curated Islamic ebook library',
                'Works offline as PWA',
              ],
              screenshot: '/screenshots/hero.png',
              softwareVersion: '1.0.0',
              author: { '@type': 'Organization', name: 'Noor Team' },
            }),
          }}
        />
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <SessionProviderWrapper>
            <AnalyticsProvider enabled={analyticsOn}>
              <PwaRegister />
              <InstallPrompt />
              <HtmlDirSync />
              {children}
              <Toaster />
            </AnalyticsProvider>
            <Analytics />
          </SessionProviderWrapper>
        </ThemeProvider>
      </body>
    </html>
  );
}