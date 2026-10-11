'use client';

import { useRef, useMemo } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ChevronDown, Sparkles, Download, Star, Moon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { createSeededRandom, getSeed } from '@/lib/seeded-random';
import Link from 'next/link';

interface HeroSectionProps {
  onOpenApp: () => void;
  onInstallApp: () => void;
  title: string;
  description: string;
  getStarted: string;
  installApp: string;
  scrollIndicator: string;
  locale: string;
}

/* Generate floating particles once */
function useParticles(count: number) {
  const rand = useMemo(() => createSeededRandom(getSeed()), []);
  return useMemo(() => {
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      x: rand() * 100,
      y: rand() * 100,
      size: rand() * 3 + 1,
      duration: rand() * 20 + 15,
      delay: rand() * 10,
      isGold: rand() > 0.6,
    }));
  }, [count, rand]);
}

export function HeroSection({ onOpenApp, onInstallApp, title, description, getStarted, installApp, scrollIndicator, locale }: HeroSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const particles = useParticles(40);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', '40%']);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const scale = useTransform(scrollYProgress, [0, 0.7], [1, 0.9]);

  return (
    <section
      ref={ref}
      id="hero"
      className="relative min-h-screen flex items-center justify-center overflow-hidden"
      aria-label="Hero section"
    >
      {/* Deep space base — translucent so the real galaxy shows through */}
      <div className="absolute inset-0 bg-[#030208]/55" />

      {/* Nebula clouds — animated */}
      <div className="absolute inset-0 overflow-hidden">
        {/* Emerald nebula - top left */}
        <motion.div
          className="absolute -top-1/4 -left-1/4 w-[80vw] h-[80vw] max-w-[900px] max-h-[900px] rounded-full opacity-30 blur-[100px]"
          style={{ background: 'radial-gradient(circle, rgba(5,150,105,0.3) 0%, rgba(5,150,105,0.05) 40%, transparent 70%)' }}
          animate={{ scale: [1, 1.15, 1], x: [0, 30, 0], y: [0, -20, 0] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Gold nebula - center right */}
        <motion.div
          className="absolute -bottom-1/4 -right-1/4 w-[70vw] h-[70vw] max-w-[800px] max-h-[800px] rounded-full opacity-25 blur-[100px]"
          style={{ background: 'radial-gradient(circle, rgba(212,165,116,0.3) 0%, rgba(212,165,116,0.05) 40%, transparent 70%)' }}
          animate={{ scale: [1, 1.1, 1], x: [0, -25, 0], y: [0, 15, 0] }}
          transition={{ duration: 30, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Deep teal nebula - bottom */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] h-[60vw] max-w-[700px] max-h-[700px] rounded-full opacity-20 blur-[120px]"
          style={{ background: 'radial-gradient(circle, rgba(20,80,70,0.4) 0%, transparent 60%)' }}
          animate={{ scale: [1, 1.2, 1] }}
          transition={{ duration: 35, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Subtle purple/violet cosmic dust */}
        <motion.div
          className="absolute top-[20%] right-[10%] w-[40vw] h-[40vw] max-w-[500px] max-h-[500px] rounded-full opacity-10 blur-[80px]"
          style={{ background: 'radial-gradient(circle, rgba(100,60,180,0.4) 0%, transparent 60%)' }}
          animate={{ x: [0, 40, 0], y: [0, -30, 0] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      {/* Animated aurora / light streaks */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute top-0 left-0 right-0 h-[1px]"
          style={{
            background: 'linear-gradient(90deg, transparent, rgba(5,150,105,0.4), rgba(212,165,116,0.3), rgba(5,150,105,0.4), transparent)',
          }}
          animate={{ opacity: [0.3, 0.8, 0.3], scaleX: [0.8, 1.2, 0.8] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        {/* Orbital ring */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full border border-emerald-500/[0.06]"
          animate={{ rotate: [0, 360] }}
          transition={{ duration: 120, repeat: Infinity, ease: 'linear' }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] h-[400px] rounded-full border border-[#D4A574]/[0.05]"
          animate={{ rotate: [360, 0] }}
          transition={{ duration: 90, repeat: Infinity, ease: 'linear' }}
        />
      </div>

      {/* Floating golden particles */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className={`absolute rounded-full ${p.isGold ? 'bg-[#D4A574]' : 'bg-emerald-400'}`}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.size,
            boxShadow: `0 0 ${p.size * 3}px ${p.isGold ? 'rgba(212,165,116,0.4)' : 'rgba(52,211,153,0.4)'}`,
          }}
          animate={{
            y: [-20, 20, -20],
            x: [-10, 10, -10],
            opacity: [0.2, 0.8, 0.2],
          }}
          transition={{
            duration: p.duration,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: p.delay,
          }}
        />
      ))}

      {/* 3D floating Islamic crescent moon */}
      <motion.div
        className="absolute top-[18%] right-[12%] w-16 h-16 text-[#D4A574]/10"
        animate={{ y: [-15, 15, -15], rotateY: [0, 180, 360], rotateZ: [-10, 10, -10] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
        style={{ perspective: 500, transformStyle: 'preserve-3d' }}
      >
        <Moon className="w-full h-full" strokeWidth={1} />
      </motion.div>

      {/* 3D floating 8-pointed star */}
      <motion.div
        className="absolute bottom-[25%] left-[10%] w-12 h-12"
        animate={{ y: [-10, 10, -10], rotate: [0, 360], scale: [0.8, 1.1, 0.8] }}
        transition={{ duration: 25, repeat: Infinity, ease: 'easeInOut' }}
        style={{ perspective: 500, transformStyle: 'preserve-3d' }}
      >
        <Star className="w-full h-full text-emerald-400/10" strokeWidth={0.5} />
      </motion.div>

      {/* Content */}
      <motion.div
        style={{ y, opacity, scale }}
        className="relative z-10 text-center px-6 max-w-4xl mx-auto"
      >
        {/* Decorative Arabic pattern above Bismillah */}
        <motion.div
          className="flex items-center justify-center gap-4 mb-8"
          initial={{ opacity: 0, scaleX: 0 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ duration: 1, delay: 0.1 }}
        >
          <div className="h-px w-16 bg-gradient-to-r from-transparent to-[#D4A574]/30" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#D4A574]/40 rotate-45" />
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/30 rotate-45" />
          <div className="w-1.5 h-1.5 rounded-full bg-[#D4A574]/40 rotate-45" />
          <div className="h-px w-16 bg-gradient-to-l from-transparent to-[#D4A574]/30" />
        </motion.div>

        {/* Bismillah */}
        <motion.p
          className="font-[family-name:var(--font-amiri)] text-[#D4A574]/80 text-xl sm:text-2xl md:text-3xl mb-8 tracking-[0.15em]"
          style={{
            textShadow: '0 0 40px rgba(212,165,116,0.3), 0 0 80px rgba(212,165,116,0.1)',
          }}
          initial={{ opacity: 0, y: 30, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.8, delay: 0.1 }}
        >
          بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
        </motion.p>

        {/* App Name — shimmer effect */}
        <motion.h1
          className="text-6xl sm:text-7xl md:text-8xl lg:text-9xl font-black mb-6 tracking-tighter leading-none"
          initial={{ opacity: 0, y: 40, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2, type: 'spring', stiffness: 80 }}
        >
          <span
            className="bg-clip-text text-transparent animate-[shimmer_3s_ease_in_out_infinite]"
            style={{
              backgroundImage: 'linear-gradient(110deg, #D4A574 0%, #F5DEB3 20%, #fff 40%, #F5DEB3 60%, #D4A574 80%, #F5DEB3 100%)',
              backgroundSize: '200% 100%',
              WebkitTextStroke: '1px rgba(212,165,116,0.15)',
            }}
          >
            Noor
          </span>
        </motion.h1>

        {/* Glow line under title */}
        <motion.div
          className="h-px mx-auto mb-8 max-w-xs"
          style={{
            background: 'linear-gradient(90deg, transparent, #D4A574, #059669, #D4A574, transparent)',
          }}
          initial={{ scaleX: 0, opacity: 0 }}
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{ duration: 0.9, delay: 0.4 }}
        />

        {/* Tagline */}
        <motion.p
          className="text-2xl sm:text-3xl md:text-4xl text-white/90 font-light mb-3 tracking-wide"
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.5 }}
        >
          {title}
        </motion.p>

        {/* Arabic tagline */}
        <motion.p
          className="font-[family-name:var(--font-amiri)] text-[#D4A574]/50 text-base sm:text-lg mb-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.6 }}
        >
          رفيقك الإسلامي الشامل
        </motion.p>

        {/* Subtitle */}
        <motion.p
          className="text-sm sm:text-base text-white/40 max-w-xl mx-auto mb-12 leading-relaxed"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.7 }}
        >
          {description}
        </motion.p>

        {/* CTA Buttons */}
        <motion.div
          className="flex flex-col sm:flex-row items-center justify-center gap-4"
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.85 }}
        >
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
            <Link
              href={`/${locale}/account`}
              className="relative inline-flex items-center justify-center gap-2 h-14 px-10 text-base font-medium text-white whitespace-nowrap rounded-2xl overflow-hidden transition-all duration-500 group no-underline hover:brightness-110"
              style={{
                background: 'linear-gradient(135deg, #059669, #047857)',
                boxShadow: '0 0 30px rgba(5,150,105,0.3), 0 0 60px rgba(5,150,105,0.1)',
              }}
            >
              <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
              <Sparkles className="w-5 h-5 relative z-10" />
              <span className="relative z-10">{getStarted}</span>
            </Link>
          </motion.div>
          <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.97 }}>
            <Button
              size="lg"
              variant="outline"
              onClick={onInstallApp}
              className="relative inline-flex items-center justify-center gap-2 h-14 px-10 text-base font-semibold rounded-2xl overflow-hidden transition-all duration-500 group whitespace-nowrap border-0 text-[#0C0A09] hover:text-[#0C0A09] hover:brightness-110"
              style={{
                background: 'linear-gradient(135deg, #D4A574, #F5DEB3, #D4A574)',
                boxShadow: '0 0 30px rgba(212,165,116,0.3), 0 0 60px rgba(212,165,116,0.1)',
              }}
            >
              <span className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/40 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000" />
              <Download className="w-5 h-5 relative z-10" />
              <span className="relative z-10">{installApp}</span>
            </Button>
          </motion.div>
        </motion.div>
      </motion.div>

      {/* Scroll indicator */}
      <motion.div
        className="absolute bottom-10 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 z-10"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.3, duration: 0.8 }}
      >
        <span className="text-white/20 text-[10px] tracking-[0.3em] uppercase font-light">{scrollIndicator}</span>
        <motion.div
          className="w-5 h-8 rounded-full border border-white/10 flex items-start justify-center p-1.5"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <motion.div
            className="w-1 h-1.5 rounded-full bg-[#D4A574]/60"
            animate={{ y: [0, 12, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.div>
      </motion.div>

      {/* Bottom nebula fade */}
      <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-[#0C0A09] via-[#0C0A09]/80 to-transparent" />
    </section>
  );
}