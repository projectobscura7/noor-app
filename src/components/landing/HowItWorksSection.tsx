'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { Globe, Download, Smartphone } from 'lucide-react';

const steps = [
  {
    icon: Globe,
    title: 'Visit & Explore',
    titleAr: 'زُر واستكشف',
    description: 'Open the app in your browser and discover all features',
  },
  {
    icon: Download,
    title: 'Install as App',
    titleAr: 'ثبّت كتطبيق',
    description: 'Add to home screen for a native app experience',
  },
  {
    icon: Smartphone,
    title: 'Use Anywhere',
    titleAr: 'استخدم في أي مكان',
    description: 'Works offline, syncs your progress, always with you',
  },
];

const stepVariants = {
  hidden: { opacity: 0, y: 40, scale: 0.95 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: i * 0.3,
      duration: 1.1,
      ease: [0.25, 0.1, 0.25, 1] as any,
    },
  }),
} as any;

/* Glowing dot that travels along the connecting line */
function TravelingDot({ delay, color }: { delay: number; color: string }) {
  return (
    <motion.div
      className="absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full"
      style={{
        background: color,
        boxShadow: `0 0 12px ${color}, 0 0 24px ${color}`,
      }}
      initial={{ left: '0%', opacity: 0 }}
      animate={{ left: ['0%', '100%', '0%'], opacity: [0, 1, 0] }}
      transition={{
        duration: 4,
        delay,
        repeat: Infinity,
        ease: 'easeInOut',
      }}
    />
  );
}

export function HowItWorksSection() {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section
      ref={ref}
      id="how-it-works"
      className="relative py-28 sm:py-36 bg-[#030208]/65 overflow-hidden"
      aria-label="How it works"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      {/* Cosmic background gradients */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/3 left-1/4 w-[500px] h-[500px] rounded-full bg-emerald-600/[0.03] blur-[120px]" />
        <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[400px] rounded-full bg-[#D4A574]/[0.02] blur-[100px]" />
      </div>

      {/* Subtle starfield dots */}
      <div className="absolute inset-0 opacity-20" style={{
        backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.15) 1px, transparent 1px)',
        backgroundSize: '120px 120px',
      }} />

      <div className="relative z-10 max-w-5xl mx-auto px-6">
        {/* Header */}
        <motion.div
          className="text-center mb-20 sm:mb-24"
          initial={{ opacity: 0, y: 30 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7 }}
        >
          <motion.span
            className="inline-block text-xs tracking-[0.3em] uppercase text-[#D4A574]/50 mb-4 font-medium"
            initial={{ opacity: 0, letterSpacing: '0.5em' }}
            animate={isInView ? { opacity: 1, letterSpacing: '0.3em' } : {}}
            transition={{ duration: 0.8, delay: 0.2 }}
          >
            How It Works
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            Get Started in{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              Seconds
            </span>
          </h2>
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl">
            ابدأ في ثوانٍ — لا حاجة لمتجر التطبيقات
          </p>
        </motion.div>

        {/* Steps */}
        <div className="relative">
          {/* Animated connecting line (desktop) — spans center-to-center, circles mask the ends */}
          <div className="hidden md:block absolute top-[44px] left-[16.67%] right-[16.67%] h-px pointer-events-none">
            {/* Base line */}
            <motion.div
              className="absolute inset-0 origin-left"
              style={{
                background: 'linear-gradient(90deg, rgba(212,165,116,0.15), rgba(16,185,129,0.25), rgba(212,165,116,0.15))',
              }}
              initial={{ scaleX: 0 }}
              animate={isInView ? { scaleX: 1 } : {}}
              transition={{ duration: 1.8, delay: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            />
            {/* Glow line on top */}
            <motion.div
              className="absolute inset-0 origin-left"
              style={{
                background: 'linear-gradient(90deg, transparent, rgba(16,185,129,0.3), transparent)',
                filter: 'blur(4px)',
              }}
              initial={{ scaleX: 0 }}
              animate={isInView ? { scaleX: 1 } : {}}
              transition={{ duration: 1.8, delay: 0.8, ease: [0.25, 0.1, 0.25, 1] }}
            />
            {/* Traveling dots */}
            {isInView && (
              <>
                <TravelingDot delay={1.5} color="rgba(16,185,129,0.7)" />
                <TravelingDot delay={3.5} color="rgba(212,165,116,0.6)" />
              </>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 md:gap-0">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <motion.div
                  key={step.title}
                  custom={i}
                  variants={stepVariants}
                  initial="hidden"
                  animate={isInView ? 'visible' : 'hidden'}
                  className="flex flex-col items-center text-center"
                >
                  {/* Unified step visual: icon + number inside golden circle */}
                  <div className="relative mb-7 h-[88px] w-[88px] flex-shrink-0">
                    {/* Pulse ring — emerald */}
                    {isInView && (
                      <motion.div
                        className="absolute -inset-3 rounded-full border border-emerald-500/20"
                        animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
                        transition={{ duration: 3, repeat: Infinity, delay: i * 0.5, ease: 'easeOut' }}
                      />
                    )}
                    {/* Pulse ring — gold */}
                    {isInView && (
                      <motion.div
                        className="absolute -inset-3 rounded-full border border-[#D4A574]/15"
                        animate={{ scale: [1, 1.6, 1], opacity: [0.3, 0, 0.3] }}
                        transition={{ duration: 3, repeat: Infinity, delay: i * 0.5 + 1.5, ease: 'easeOut' }}
                      />
                    )}
                    {/* Outer glow ring (static) */}
                    <div
                      className="absolute -inset-1 rounded-full"
                      style={{
                        background: 'linear-gradient(135deg, rgba(212,165,116,0.12), rgba(16,185,129,0.08))',
                        filter: 'blur(8px)',
                      }}
                    />
                    {/* Main circle — z-20 ensures it masks the connecting line */}
                    <div
                      className="absolute inset-0 rounded-full flex flex-col items-center justify-center gap-1 z-20 border border-[#D4A574]/20"
                      style={{
                        background: 'linear-gradient(145deg, #D4A574, #a07850)',
                        boxShadow: '0 0 30px rgba(212,165,116,0.25), 0 0 60px rgba(212,165,116,0.08)',
                      }}
                    >
                      <Icon className="w-6 h-6 text-[#030208]/70" strokeWidth={1.8} />
                      <span className="text-[#030208] font-bold text-xl font-[family-name:var(--font-amiri)] leading-none">
                        {i + 1}
                      </span>
                    </div>
                  </div>

                  {/* Title */}
                  <h3 className="text-lg font-bold text-white mb-1">
                    {step.title}
                  </h3>
                  {/* Arabic title */}
                  <p className="font-[family-name:var(--font-amiri)] text-sm text-[#D4A574]/50 mb-3">
                    {step.titleAr}
                  </p>
                  {/* Description */}
                  <p className="text-sm text-white/35 leading-relaxed max-w-[240px]">
                    {step.description}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}