'use client';

import { useState, useEffect, useRef } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import { useTranslations } from 'next-intl';
import { useSession, signOut } from 'next-auth/react';
import { HeroSection } from './HeroSection';
import { FeaturesSection } from './FeaturesSection';
import { HowItWorksSection } from './HowItWorksSection';
import { ScreenshotsSection } from './ScreenshotsSection';
import { StatsSection } from './StatsSection';
import { FAQSection } from './FAQSection';
import { CTASection } from './CTASection';
import { TestimonialsSection } from './TestimonialsSection';
import { LandingFooter } from './LandingFooter';
import { GalaxyBackground } from './GalaxyBackground';
import { FeedbackWidget } from '@/components/feedback/FeedbackWidget';
import { ChevronUp } from 'lucide-react';
import Link from 'next/link';
import { MoonStar as MoonStarIcon, User, LogOut, Menu, X, Settings, ChevronDown } from 'lucide-react';
import { hasInstallPrompt, installPwa, isIOS, isStandalone } from '@/lib/pwa-install';
import { purgeUserCaches } from '@/lib/cache-purge';
import { toast } from 'sonner';

interface LandingPageProps {
  onOpenApp: () => void;
  locale: string;
}

export default function LandingPage({ onOpenApp, locale }: LandingPageProps) {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const t = useTranslations('home') as any;
  const tCommon = useTranslations('common') as any;
  const tNav = useTranslations('nav') as any;

  useEffect(() => {
    const handleScroll = () => {
      setShowScrollTop(window.scrollY > 400);
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleInstallApp = async () => {
    if (typeof window === 'undefined') return;

    // Already installed as an app → tell the user instead of doing nothing.
    if (isStandalone()) {
      toast.info(t('hero.installAlready') || 'Noor is already installed');
      return;
    }

    let outcome = await installPwa();

    // The browser fires `beforeinstallprompt` shortly after page load — if the
    // user clicked before it arrived, poll until Chrome delivers it (up to 4s)
    // instead of giving up after a single short retry.
    if (outcome === 'unavailable' && !isIOS() && !isStandalone()) {
      const deadline = Date.now() + 4000;
      while (outcome === 'unavailable' && Date.now() < deadline && !hasInstallPrompt()) {
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      if (hasInstallPrompt()) outcome = await installPwa();
    }

    if (outcome === 'installed') {
      toast.success(t('hero.installStarted') || 'Follow the browser dialog to finish installing');
      return;
    }

    if (outcome === 'unavailable') {
      // No native prompt: iOS, Firefox/Safari desktop, non-HTTPS origin, or
      // already-installed browsers. ALWAYS show manual instructions so the
      // button never appears to do nothing.
      window.dispatchEvent(new Event('noor:show-install-instructions'));
    }
    // 'dismissed' → the user closed the native dialog; stay put.
    // The button must ONLY download & install the app — it never opens or
    // navigates to the website (that's the "Get Started" button's job).
  };

  return (
    <div className="min-h-screen bg-[#030208] text-white" style={{ scrollBehavior: 'smooth' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Noor',
            applicationCategory: 'LifestyleApplication',
            operatingSystem: 'Web, Android, iOS',
            offers: {
              '@type': 'Offer',
              price: '0',
              priceCurrency: 'USD',
              availability: 'https://schema.org/InStock',
            },
            description: tCommon('description'),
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
            datePublished: '2024-01-01',
            author: {
              '@type': 'Organization',
              name: 'Noor Team',
            },
          }),
        }}
      />
      
      <GalaxyBackground />

      {/* Scroll progress tracker — slim emerald→gold line pinned to the top */}
      <ScrollProgressBar />

      <LandingNav scrolled={scrolled} t={tNav} tCommon={tCommon} locale={locale} />

      {/* Single uniform veil across ALL sections — no per-section backgrounds,
          so the galaxy reads as one continuous canvas while scrolling */}
      <main className="relative z-10 bg-[#030208]/50">
        <HeroSection 
          onOpenApp={onOpenApp} 
          onInstallApp={handleInstallApp} 
          title={t('hero.title')}
          description={t('hero.description')}
          getStarted={t('hero.getStarted')}
          installApp={t('hero.installApp')}
          scrollIndicator={t('hero.scrollIndicator')}
          locale={locale}
        />
        <FeaturesSection t={t} />
        <HowItWorksSection />
        <ScreenshotsSection />
        <StatsSection />
        <TestimonialsSection />
        <FAQSection />
        <CTASection onOpenApp={onOpenApp} t={t.raw('cta')} locale={locale} />
      </main>

      <FeedbackWidget triggerText={tCommon('feedback') || 'Feedback'} />
      <LandingFooter t={tCommon} locale={locale} />

      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-8 right-8 z-50 w-12 h-12 rounded-full bg-emerald-600 bg-opacity-80 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-600/25 transition-all duration-300 flex items-center justify-center focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:ring-offset-2 focus:ring-offset-[#030208]"
          aria-label="Scroll to top"
        >
          <ChevronUp className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}

function ScrollProgressBar() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });
  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX }}
      className="fixed top-0 inset-x-0 h-[2px] z-[60] origin-left rtl:origin-right pointer-events-none bg-gradient-to-r from-emerald-500 via-teal-400 to-[#D4A574]"
    />
  );
}

function LandingNav({ scrolled, t, tCommon, locale }: { scrolled: boolean; t: any; tCommon: any; locale: string }) {
  const { data: session, status } = useSession();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isLoggedIn = !!session?.user;

  // Close the user dropdown when clicking outside of it
  useEffect(() => {
    if (!userMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [userMenuOpen]);

  // Close the mobile menu when the viewport grows to desktop size
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768) setMobileMenuOpen(false);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleSignOut = async () => {
    setUserMenuOpen(false);
    setMobileMenuOpen(false);
    // Purge cached user data before next-auth's full-page redirect.
    await purgeUserCaches();
    await signOut({ callbackUrl: `/${locale}` });
  };

  const user = session?.user;
  const initials =
    user?.name
      ?.split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) ??
    user?.email?.[0]?.toUpperCase() ??
    'U';

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-[#030208]/75 backdrop-blur-xl border-b border-white/[0.05] shadow-[0_8px_30px_rgba(0,0,0,0.35)]'
          : 'bg-transparent border-b border-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        {/* Logo Area */}
        <Link href="/" className="flex items-center gap-3 group" aria-label="Noor home">
          <div className="relative">
            <div className="absolute inset-0 bg-emerald-500 blur-md opacity-40 group-hover:opacity-70 transition-opacity" />
            <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-lg transition-transform group-hover:scale-110 duration-300">
              <MoonStarIcon className="w-6 h-6 text-white" />
            </div>
          </div>
          <span className="text-xl font-bold tracking-tight">
            <span className="bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
              Noor
            </span>
          </span>
        </Link>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Main navigation">
          {[
            { label: t('features'), href: '#features' },
            { label: t('howItWorks'), href: '#how-it-works' },
            { label: t('faq'), href: '#faq' },
            { label: t('contact'), href: `/${locale}/contact` },
          ].map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="text-sm font-medium text-white/70 hover:text-white transition-colors duration-300 relative group py-2"
            >
              {link.label}
              <span className="absolute bottom-0 left-0 w-0 h-[2px] bg-emerald-500 transition-all duration-300 group-hover:w-full" />
            </Link>
          ))}
        </nav>

        {/* Mobile menu button */}
        <button
          type="button"
          className="md:hidden p-2 text-white/70 hover:text-white"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>

        {/* Auth CTA / User Menu */}
        <div className="flex items-center gap-3">
          {status === 'loading' ? (
            <div className="h-10 w-24 rounded-full bg-white/5 animate-pulse" aria-hidden="true" />
          ) : isLoggedIn ? (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                className="flex items-center gap-2 h-10 px-4 rounded-full bg-white/5 hover:bg-white/10 text-white transition-all duration-300"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                aria-label="User menu"
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
              >
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center overflow-hidden">
                  {user?.image ? (
                    <img src={user.image} alt={user.name ?? 'User'} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-white font-medium text-sm">{initials}</span>
                  )}
                </div>
                <span className="hidden sm:block text-sm font-medium max-w-[120px] truncate">
                  {user?.name ?? user?.email ?? 'User'}
                </span>
                <ChevronDown className={`hidden sm:block w-4 h-4 text-white/40 transition-transform duration-300 ${userMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-[#0A0A0F] bg-opacity-95 backdrop-blur-xl border border-white/10 rounded-xl shadow-lg py-2 z-50">
                  <div className="px-4 py-3 border-b border-white/10">
                    <p className="font-medium text-white text-sm truncate">{user?.name ?? 'User'}</p>
                    <p className="text-white/50 text-xs truncate">{user?.email ?? ''}</p>
                  </div>
                  <a
                    href={`/${locale}/account`}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-white/70 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <User className="w-4 h-4" />
                    <span>{tCommon('profile')}</span>
                  </a>
                  <a
                    href={`/${locale}/account?tab=preferences`}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-white/70 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <Settings className="w-4 h-4" />
                    <span>{tCommon('settings')}</span>
                  </a>
                  <hr className="my-2 border-white/10" />
                  <button
                    type="button"
                    className="flex items-center gap-3 w-full px-4 py-3 text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                    onClick={handleSignOut}
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{tCommon('logout')}</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <a
                href={`/${locale}/login`}
                className="hidden sm:block h-10 px-6 rounded-full text-sm font-medium transition-all duration-300 text-white/70 hover:text-white hover:bg-white/10 no-underline flex items-center justify-center"
              >
                <span className="flex items-center justify-center h-full leading-none">{tCommon('signIn')}</span>
              </a>
              <a
                href={`/${locale}/account`}
                className="h-10 px-7 rounded-full text-sm font-semibold transition-all duration-300 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-[0_4px_14px_rgba(16,185,129,0.35)] hover:shadow-[0_6px_20px_rgba(16,185,129,0.5)] hover:-translate-y-0.5 active:translate-y-0 no-underline whitespace-nowrap flex items-center justify-center"
              >
                <span className="flex items-center justify-center h-full leading-none">{tCommon('openApp')}</span>
              </a>
            </>
          )}
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#030208] bg-opacity-95 backdrop-blur-xl border-t border-white/10 px-6 py-4 animate-slide-down">
          <nav className="flex flex-col gap-2" aria-label="Mobile navigation">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-3 text-sm font-medium text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            >
              {t('features')}
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-3 text-sm font-medium text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            >
              {t('howItWorks')}
            </a>
            <a
              href="#faq"
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-3 text-sm font-medium text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            >
              {t('faq')}
            </a>
            <a
              href={`/${locale}/contact`}
              onClick={() => setMobileMenuOpen(false)}
              className="px-4 py-3 text-sm font-medium text-white/70 hover:text-white hover:bg-white/5 rounded-lg transition-colors"
            >
              {t('contact')}
            </a>
          </nav>
          <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
            {status === 'loading' ? (
              <div className="h-10 w-full rounded-full bg-white/5 animate-pulse" aria-hidden="true" />
            ) : isLoggedIn ? (
              <>
                <a
                  href={`/${locale}/account`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 px-6 rounded-full text-sm font-semibold transition-all duration-300 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-[0_4px_14px_rgba(16,185,129,0.35)] hover:shadow-[0_6px_20px_rgba(16,185,129,0.5)] no-underline flex items-center justify-center"
                >
                  {tCommon('openApp')}
                </a>
                <a
                  href={`/${locale}/account`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 px-6 rounded-full text-sm font-medium transition-all duration-300 text-white/70 hover:text-white hover:bg-white/10 border border-white/10 no-underline flex items-center justify-center"
                >
                  {tCommon('profile')}
                </a>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="h-10 px-6 rounded-full text-sm font-medium transition-all duration-300 text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20 flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  {tCommon('logout')}
                </button>
              </>
            ) : (
              <>
                <a
                  href={`/${locale}/login`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 px-6 rounded-full text-sm font-medium transition-all duration-300 text-white/70 hover:text-white hover:bg-white/10 border border-white/10 no-underline flex items-center justify-center"
                >
                  {tCommon('signIn')}
                </a>
                <a
                  href={`/${locale}/account`}
                  onClick={() => setMobileMenuOpen(false)}
                  className="h-10 px-6 rounded-full text-sm font-semibold transition-all duration-300 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-[0_4px_14px_rgba(16,185,129,0.35)] hover:shadow-[0_6px_20px_rgba(16,185,129,0.5)] no-underline flex items-center justify-center"
                >
                  {tCommon('openApp')}
                </a>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}