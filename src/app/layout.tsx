import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Amiri, Amiri_Quran } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { SessionProviderWrapper } from "@/components/auth/SessionProviderWrapper";
import { PwaRegister } from "@/components/pwa-register";
import Script from "next/script";
import { HtmlDirSync } from "@/components/html-dir-sync";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { MotionProvider } from "@/components/motion-provider";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { getAppUrl } from "@/lib/env";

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
  // Draw edge-to-edge on notched devices; shells consume the safe-area insets.
  viewportFit: "cover",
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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // This layout must stay free of request APIs (`headers`, `cookies`): one
  // call here opts every route — including the marketing landing page — into
  // dynamic rendering. The inline script below sets lang/dir before paint for
  // localized routes, and HtmlDirSync keeps it in sync after navigation.
  return (
    <html lang="en" dir="ltr" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-start-url" content="/en/prayer-times" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* Runs before the body paints. Keeps the root layout static while
            still giving Arabic/Russian pages the right lang/dir early. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(function(){try{var s=location.pathname.split('/')[1];var rtl={ar:1,fa:1,he:1,ur:1};if(s==='en'||s==='ru'||s==='ar'){document.documentElement.lang=s;document.documentElement.dir=rtl[s]?'rtl':'ltr';}}catch(e){}})();",
          }}
        />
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
            <AnalyticsProvider>
              <PwaRegister />
              <HtmlDirSync />
              <MotionProvider>{children}</MotionProvider>
              <Toaster />
            </AnalyticsProvider>
            {/*
              Vercel Web Analytics only exists on Vercel. On a self-hosted VPS
              the SDK still injects a va.vercel-scripts.com script, which the
              CSP blocks (a console error on every page) and which has nowhere
              to send data. Self-hosted analytics go through AnalyticsProvider.
            */}
            {process.env.VERCEL ? <Analytics /> : null}
          </SessionProviderWrapper>
        </ThemeProvider>
      </body>
    </html>
  );
}