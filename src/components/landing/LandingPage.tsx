'use client';

import { HeroSection } from './HeroSection';
import { FeaturesSection } from './FeaturesSection';
import { HowItWorksSection } from './HowItWorksSection';
import { ScreenshotsSection } from './ScreenshotsSection';
import { StatsSection } from './StatsSection';
import { FAQSection } from './FAQSection';
import { CTASection } from './CTASection';
import { LandingFooter } from './LandingFooter';
import { GalaxyBackground } from './GalaxyBackground';

interface LandingPageProps {
  onOpenApp: () => void;
}

export default function LandingPage({ onOpenApp }: LandingPageProps) {
  const handleInstallApp = () => {
    if (typeof window !== 'undefined' && 'BeforeInstallPromptEvent' in window) {
      window.dispatchEvent(new Event('trigger-install'));
    } else {
      onOpenApp();
    }
  };

  return (
    <div className="min-h-screen bg-[#030208] text-white" style={{ scrollBehavior: 'smooth' }}>
      {/* Animated star field canvas — persists across all sections */}
      <GalaxyBackground />

      {/* Sticky minimal navbar */}
      <LandingNav onOpenApp={onOpenApp} />

      <main className="relative z-10">
        <HeroSection onOpenApp={onOpenApp} onInstallApp={handleInstallApp} />
        <FeaturesSection />
        <HowItWorksSection />
        <ScreenshotsSection />
        <StatsSection />
        <FAQSection />
        <CTASection onOpenApp={onOpenApp} />
      </main>

      <LandingFooter />
    </div>
  );
}

/* ── Minimal glassmorphism navbar ── */
function LandingNav({ onOpenApp }: { onOpenApp: () => void }) {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[#030208]/60 backdrop-blur-2xl border-b border-white/[0.04]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
        {/* Logo */}
        <a href="#hero" className="flex items-center gap-2.5 group" aria-label="Noor home">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center shadow-lg shadow-emerald-500/20 group-hover:shadow-emerald-500/40 transition-shadow duration-500">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="text-white">
              <path d="M12 2L9.19 8.63 2 9.24l5.46 4.73L5.82 21 12 17.27 18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2z" fill="currentColor" />
            </svg>
          </div>
          <span className="text-base font-bold tracking-tight">
            <span className="bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
              Noor
            </span>
          </span>
        </a>

        {/* Desktop nav links */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          {[
            { label: 'Features', href: '#features' },
            { label: 'How It Works', href: '#how-it-works' },
            { label: 'FAQ', href: '#faq' },
          ].map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="px-3 py-1.5 rounded-lg text-sm text-white/40 hover:text-white/70 hover:bg-white/[0.04] transition-all duration-300"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* CTA buttons */}
        <div className="flex items-center gap-2">
          <a
            href="/noor-app.zip"
            download="noor-app.zip"
            className="h-8 px-3 sm:px-4 rounded-lg text-xs font-medium transition-all duration-300 border border-white/10 text-white/60 hover:text-white hover:border-white/20 hover:bg-white/[0.04] flex items-center gap-1.5 no-underline"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3" /></svg>
            <span className="hidden sm:inline">Download ZIP</span>
            <span className="sm:hidden">ZIP</span>
          </a>
          <button
            onClick={onOpenApp}
            className="h-8 px-3 sm:px-4 rounded-lg text-xs font-medium transition-all duration-500 bg-emerald-600/80 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-600/10 hover:shadow-emerald-600/25"
          >
            Open App
          </button>
        </div>
      </div>
    </header>
  );
}