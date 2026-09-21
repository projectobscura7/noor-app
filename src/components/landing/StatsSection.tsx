'use client';

import { useRef, useEffect, useState } from 'react';
import { motion, useInView } from 'framer-motion';

const stats = [
  { value: 114, label: 'Surahs', labelAr: 'سورة', target: 114 },
  { value: 6236, label: 'Ayahs', labelAr: 'آية', target: 6236, display: '6,236' },
  { value: 7, label: 'Reciters', labelAr: 'قارئ', target: 7 },
  { value: 30, label: 'Juz', labelAr: 'جزء', target: 30 },
];

function AnimatedCounter({
  target,
  display,
  isInView,
  index,
}: {
  target: number;
  display?: string;
  isInView: boolean;
  index: number;
}) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isInView) return;

    let start = 0;
    const duration = 2200;
    const startTime = performance.now();

    function step(now: number) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * target);
      setCount(current);

      if (progress < 1) {
        requestAnimationFrame(step);
      }
    }

    requestAnimationFrame(step);
  }, [isInView, target]);

  const formatted = display
    ? display.replace(/\d[\d,]*/, count.toLocaleString())
    : count.toLocaleString();

  return (
    <div className="relative flex flex-col items-center">
      {/* Pulsing ring behind counter */}
      {isInView && (
        <motion.div
          className="absolute inset-[-20px] rounded-full border border-emerald-500/15"
          animate={{ scale: [1, 1.3, 1], opacity: [0.5, 0, 0.5] }}
          transition={{ duration: 2.5, repeat: Infinity, delay: index * 0.4, ease: 'easeOut' }}
        />
      )}
      {isInView && (
        <motion.div
          className="absolute inset-[-20px] rounded-full border border-[#D4A574]/10"
          animate={{ scale: [1, 1.5, 1], opacity: [0.3, 0, 0.3] }}
          transition={{ duration: 2.5, repeat: Infinity, delay: index * 0.4 + 1.2, ease: 'easeOut' }}
        />
      )}

      {/* The actual counter with glow */}
      <span
        className="relative font-[family-name:var(--font-amiri)] text-5xl sm:text-6xl md:text-7xl font-bold bg-gradient-to-b from-[#F5DEB3] to-[#D4A574] bg-clip-text text-transparent tabular-nums"
        style={{
          textShadow: '0 0 40px rgba(212,165,116,0.3), 0 0 80px rgba(212,165,116,0.1)',
          // bg-clip-text doesn't work with text-shadow directly, but we keep it for the glow container
        }}
      >
        {/* Invisible text shadow layer */}
        <span className="absolute inset-0 text-[#D4A574]/20 blur-xl select-none" aria-hidden="true">
          {formatted}
        </span>
        <span className="relative">{formatted}</span>
      </span>
    </div>
  );
}

const statVariants = {
  hidden: { opacity: 0, y: 40, scale: 0.9 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: i * 0.2,
      duration: 0.8,
      ease: [0.22, 1, 0.36, 1],
    },
  }),
};

export function StatsSection() {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-60px' });

  return (
    <section
      ref={ref}
      id="stats"
      className="relative py-24 sm:py-32 bg-[#030208]/65 overflow-hidden"
      aria-label="Quran statistics"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      {/* Animated gradient mesh background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          className="absolute top-1/4 left-1/4 w-[400px] h-[400px] rounded-full bg-emerald-600/[0.04] blur-[120px]"
          animate={{ x: [0, 40, 0], y: [0, -30, 0], scale: [1, 1.2, 1] }}
          transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute bottom-1/4 right-1/4 w-[350px] h-[350px] rounded-full bg-[#D4A574]/[0.03] blur-[100px]"
          animate={{ x: [0, -30, 0], y: [0, 20, 0], scale: [1, 1.15, 1] }}
          transition={{ duration: 25, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full bg-teal-600/[0.02] blur-[100px]"
          animate={{ scale: [1, 1.3, 1] }}
          transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      {/* Subtle grid pattern overlay */}
      <div className="absolute inset-0 opacity-15 pointer-events-none" style={{
        backgroundImage: `
          linear-gradient(rgba(212,165,116,0.04) 1px, transparent 1px),
          linear-gradient(90deg, rgba(212,165,116,0.04) 1px, transparent 1px)
        `,
        backgroundSize: '80px 80px',
      }} />

      {/* Decorative Arabic watermark */}
      <div
        className="absolute inset-0 flex items-center justify-center pointer-events-none select-none"
        aria-hidden="true"
      >
        <span
          className="font-[family-name:var(--font-amiri)] text-[12rem] sm:text-[16rem] md:text-[20rem] text-white/[0.015] leading-none"
        >
          القرآن
        </span>
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-6">
        {/* Section header */}
        <motion.div
          className="text-center mb-16 sm:mb-20"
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
            The Numbers
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            The Holy Quran{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              at a Glance
            </span>
          </h2>
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl">
            القرآن الكريم في نظرة واحدة
          </p>
        </motion.div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-6">
          {stats.map((stat, i) => (
            <motion.div
              key={stat.label}
              custom={i}
              variants={statVariants}
              initial="hidden"
              animate={isInView ? 'visible' : 'hidden'}
              className="flex flex-col items-center text-center"
            >
              <AnimatedCounter
                target={stat.target}
                display={stat.display}
                isInView={isInView}
                index={i}
              />
              <span className="text-sm sm:text-base text-white/50 mt-3 tracking-wide font-medium">
                {stat.label}
              </span>
              <span className="font-[family-name:var(--font-amiri)] text-xs text-[#D4A574]/30 mt-1">
                {stat.labelAr}
              </span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}