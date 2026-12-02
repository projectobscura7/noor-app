'use client';

import { motion } from 'framer-motion';
import { MoonStar, Github, Twitter, Instagram } from 'lucide-react';
import { NewsletterSignup } from '@/components/newsletter/NewsletterSignup';
import { useTranslations } from 'next-intl';
import { Reveal } from './Reveal';

interface LandingFooterProps {
  t: any;
  locale: string;
}

export function LandingFooter({ t, locale }: LandingFooterProps) {
  const tNav = useTranslations('nav');
  const links = [
    { label: tNav('features'), href: '#features' },
    { label: tNav('howItWorks'), href: '#how-it-works' },
    { label: tNav('faq'), href: '#faq' },
    { label: tNav('contact'), href: `/${locale}/contact` },
    { label: tNav('blog'), href: `/${locale}/blog` },
    { label: tNav('guides'), href: `/${locale}/guides` },
  ];

  const socialLinks = [
    { icon: Github, label: 'GitHub', href: '#' },
    { icon: Twitter, label: 'Twitter', href: '#' },
    { icon: Instagram, label: 'Instagram', href: '#' },
  ];

  return (
    <footer className="relative bg-[#030208]/80 backdrop-blur-md overflow-hidden" aria-label="Footer">
      {/* Animated gradient line at top */}
      <div className="relative h-px">
        <motion.div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(90deg, transparent, #059669, #D4A574, #059669, transparent)',
          }}
          initial={{ scaleX: 0.5, opacity: 0.5 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 2, ease: 'easeOut' }}
        />
        {/* Glow layer */}
        <motion.div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(5,150,105,0.4), rgba(212,165,116,0.3), rgba(5,150,105,0.4), transparent)',
            filter: 'blur(4px)',
          }}
          initial={{ scaleX: 0.5, opacity: 0.3 }}
          animate={{ scaleX: 1, opacity: 0.7 }}
          transition={{ duration: 2, ease: 'easeOut' }}
        />
      </div>

      <div className="max-w-6xl mx-auto px-6 py-14 sm:py-18">
        <Reveal>
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-10">
          {/* Logo & description */}
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{
                  background: 'linear-gradient(135deg, #059669, #047857)',
                  boxShadow: '0 0 20px rgba(5,150,105,0.2)',
                }}
              >
                <MoonStar className="w-4.5 h-4.5 text-white" />
              </div>
              <span className="text-lg font-bold text-white tracking-tight">
                <span className="bg-gradient-to-r from-[#D4A574] to-[#F5DEB3] bg-clip-text text-transparent">
                  Noor
                </span>
              </span>
            </div>
            <p className="text-sm text-white/25 max-w-xs leading-relaxed">
              {t.tagline || 'Your complete Islamic companion — prayer, Quran, dhikr, and more.'}
            </p>
          </div>

          {/* Links */}
          <nav className="flex flex-wrap gap-x-8 gap-y-2" aria-label="Footer navigation">
            {links.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-sm text-white/30 hover:text-white/60 transition-all duration-300 relative group"
              >
                {link.label}
                {/* Underline animation */}
                <span className="absolute -bottom-1 left-0 w-0 h-px bg-gradient-to-r from-emerald-500 to-[#D4A574] group-hover:w-full transition-all duration-300" />
              </a>
            ))}
          </nav>

          {/* Newsletter */}
          <div id="newsletter" className="w-full md:w-1/3 scroll-mt-24">
            <NewsletterSignup variant="card" />
          </div>

          {/* Social */}
          <div className="flex items-center gap-3">
            {socialLinks.map((social) => {
              const Icon = social.icon;
              return (
                <a
                  key={social.label}
                  href={social.href}
                  aria-label={social.label}
                  className="w-10 h-10 rounded-xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm flex items-center justify-center text-white/25 hover:text-white/60 hover:border-white/[0.15] hover:bg-white/[0.04] hover:shadow-lg hover:shadow-emerald-500/5 transition-all duration-300"
                >
                  <Icon className="w-4 h-4" />
                </a>
              );
            })}
          </div>
        </div>
        </Reveal>

        {/* Bottom bar */}
        <Reveal delay={0.1}>
        <div className="mt-12 pt-8 border-t border-white/[0.04] flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col items-center sm:items-start gap-0.5">
            <p className="text-xs text-white/20">
              {t.madeWithLove || 'Made with ❤️ for the Ummah'}
            </p>
            <p className="font-[family-name:var(--font-amiri)] text-xs text-[#D4A574]/25">
              صنع بحب للأمة
            </p>
          </div>
          <p className="text-xs text-white/15">
            © {new Date().getFullYear()} Noor. All rights reserved.
          </p>
        </div>
        </Reveal>
      </div>
    </footer>
  );
}