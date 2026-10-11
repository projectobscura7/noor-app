'use client';

import { useRef, useMemo } from 'react';
import { motion, useInView } from 'framer-motion';
import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { createSeededRandom, getSeed } from '@/lib/seeded-random';
import { useTranslations } from 'next-intl';

interface CTASectionProps {
  onOpenApp: () => void;
  t: any;
  locale: string;
}

/* Generate floating particles for CTA */
function useParticles(count: number) {
  const rand = useMemo(() => createSeededRandom(getSeed()), []);
  return useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      x: rand() * 100,
      y: rand() * 100,
      size: rand() * 2.5 + 0.5,
      duration: rand() * 15 + 10,
      delay: rand() * 8,
      isGold: rand() > 0.5,
    }));
  }, [count, rand]);
}

export function CTASection({ onOpenApp, t = {}, locale }: CTASectionProps) {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });
  const particles = useParticles(25);

  return (
    <section
      ref={ref}
      id="get-started"
      className="relative py-32 sm:py-40 bg-[#030208]/65 overflow-hidden"
      aria-label="Get started"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      {/* Dramatic radial gradient background with animated mesh */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Main radial glow */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] sm:w-[800px] sm:h-[800px] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(5,150,105,0.12) 0%, rgba(5,150,105,0.04) 30%, rgba(212,165,116,0.03) 50%, transparent 70%)',
          }}
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Secondary glow — gold */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] sm:w-[500px] sm:h-[500px] rounded-full"
          style={{
            background: 'radial-gradient(circle, rgba(212,165,116,0.08) 0%, transparent 60%)',
          }}
          animate={{ scale: [1, 1.15, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        />
        {/* Animated mesh lines radiating outward */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full"
          style={{ border: '1px solid rgba(5,150,105,0.05)' }}
          animate={{ scale: [1, 1.3, 1], opacity: [0.3, 0, 0.3] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeOut' }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] rounded-full"
          style={{ border: '1px solid rgba(212,165,116,0.04)' }}
          animate={{ scale: [1, 1.4, 1], opacity: [0.2, 0, 0.2] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeOut', delay: 2 }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full"
          style={{ border: '1px solid rgba(16,185,129,0.06)' }}
          animate={{ scale: [1, 1.5, 1], opacity: [0.3, 0, 0.3] }}
          transition={{ duration: 6, repeat: Infinity, ease: 'easeOut', delay: 4 }}
        />
      </div>

      {/* Floating particles */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className={`absolute rounded-full ${p.isGold ? 'bg-[#D4A574]' : 'bg-emerald-400'}`}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.size,
            boxShadow: `0 0 ${p.size * 4}px ${p.isGold ? 'rgba(212,165,116,0.3)' : 'rgba(52,211,153,0.3)'}`,
          }}
          animate={{
            y: [-15, 15, -15],
            x: [-8, 8, -8],
            opacity: [0.1, 0.6, 0.1],
          }}
          transition={{
            duration: p.duration,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: p.delay,
          }}
        />
      ))}

      <div className="relative z-10 max-w-2xl mx-auto px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Section label */}
          <motion.span
            className="inline-block text-xs tracking-[0.3em] uppercase text-[#D4A574]/50 mb-6 font-medium"
            initial={{ opacity: 0, letterSpacing: '0.5em' }}
            animate={isInView ? { opacity: 1, letterSpacing: '0.3em' } : {}}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            {t.title || 'Get Started'}
          </motion.span>

          {/* Main heading with gradient */}
          <h2 className="text-4xl sm:text-5xl md:text-6xl font-black text-white mb-4 leading-tight">
            {t.title || 'Ready to Begin'}{' '}
            <span
              className="bg-clip-text text-transparent"
              style={{
                backgroundImage: 'linear-gradient(110deg, #D4A574, #F5DEB3, #059669, #F5DEB3, #D4A574)',
                backgroundSize: '200% 100%',
              }}
            >
              {t.subtitle || 'Your Journey?'}
            </span>
          </h2>

          {/* Arabic subtitle */}
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl mb-3">
            هل أنت مستعد لبدء رحلتك؟
          </p>

          {/* Description */}
          <p className="text-white/35 text-base sm:text-lg leading-relaxed mb-12 max-w-lg mx-auto">
            {t.description || 'Start your spiritual journey today with Noor. Read the Quran, track your prayers, and grow closer to Allah — all from one beautifully crafted app.'}
          </p>

          {/* CTA Button with pulsing glow */}
          <motion.div
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.97 }}
            className="relative inline-block"
          >
            {/* Pulsing glow ring behind button */}
            {isInView && (
              <motion.div
                className="absolute -inset-3 rounded-2xl"
                style={{
                  background: 'linear-gradient(135deg, rgba(5,150,105,0.3), rgba(212,165,116,0.2))',
                  filter: 'blur(12px)',
                }}
                animate={{ scale: [1, 1.08, 1], opacity: [0.5, 0.8, 0.5] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              />
            )}
            <Link
              href={`/${locale}/account`}
              className="relative inline-flex items-center justify-center gap-2 h-16 px-12 text-lg font-semibold text-white whitespace-nowrap rounded-2xl overflow-hidden transition-all duration-500 group no-underline hover:brightness-110"
              style={{
                background: 'linear-gradient(135deg, #059669, #047857)',
                boxShadow: '0 0 30px rgba(5,150,105,0.3), 0 0 60px rgba(5,150,105,0.1)',
              }}
            >
              {/* Shimmer sweep on hover */}
              <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
              <Sparkles className="w-5 h-5 relative z-10" />
              <span className="relative z-10">{t.button || 'Get Started Now'}</span>
            </Link>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}