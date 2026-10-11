'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';

/* Mock phone screen data — CSS-only representations */
const screens = [
  {
    title: 'Home Dashboard',
    titleAr: 'الشاشة الرئيسية',
    bg: 'from-emerald-900/80 to-emerald-950/80',
    content: (
      <div className="flex flex-col gap-2.5 px-4 pt-8">
        <div className="h-3 w-24 bg-white/20 rounded-full" />
        <div className="h-2 w-32 bg-white/10 rounded-full" />
        <div className="mt-3 grid grid-cols-2 gap-2">
          {['Quran', 'Prayer', 'Dhikr', 'Qibla'].map((label) => (
            <div key={label} className="rounded-xl bg-white/[0.07] border border-white/[0.06] p-3 flex flex-col items-center gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/20" />
              <div className="h-2 w-10 bg-white/15 rounded-full" />
            </div>
          ))}
        </div>
        <div className="mt-2 rounded-xl bg-white/[0.05] border border-white/[0.06] p-3">
          <div className="h-2 w-16 bg-[#D4A574]/30 rounded-full mb-2" />
          <div className="h-2 w-full bg-white/10 rounded-full mb-1.5" />
          <div className="h-2 w-3/4 bg-white/10 rounded-full" />
        </div>
      </div>
    ),
  },
  {
    title: 'Quran Reader',
    titleAr: 'القرآن الكريم',
    bg: 'from-[#1a2332] to-[#0f1922]',
    content: (
      <div className="flex flex-col px-4 pt-8">
        <div className="text-center mb-3">
          <div className="h-3 w-20 bg-[#D4A574]/30 rounded-full mx-auto mb-1.5" />
          <div className="h-2 w-14 bg-white/10 rounded-full mx-auto" />
        </div>
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="text-right">
              <p className="font-[family-name:var(--font-amiri)] text-white/60 text-[11px] leading-relaxed">
                بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
              </p>
              <div className="mt-1.5 h-1.5 w-full bg-white/[0.06] rounded-full" />
              <div className="mt-1 h-1.5 w-4/5 bg-white/[0.04] rounded-full ml-auto" />
            </div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2 justify-center">
          <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-emerald-400/40" />
          </div>
          <div className="h-1.5 w-20 bg-white/10 rounded-full" />
        </div>
      </div>
    ),
  },
  {
    title: 'Prayer Times',
    titleAr: 'مواقيت الصلاة',
    bg: 'from-[#0a1a1a] to-[#0C0A09]',
    content: (
      <div className="flex flex-col px-4 pt-8">
        <div className="text-center mb-3">
          <div className="h-2.5 w-24 bg-white/15 rounded-full mx-auto mb-1" />
          <div className="h-2 w-16 bg-emerald-400/30 rounded-full mx-auto" />
        </div>
        {['Fajr', 'Sunrise', 'Dhuhr', 'Asr'].map((name, i) => (
          <div key={name} className={`flex items-center justify-between py-2.5 ${i !== 3 ? 'border-b border-white/[0.06]' : ''}`}>
            <div className="flex items-center gap-2">
              <div className={`w-2 h-2 rounded-full ${i === 0 ? 'bg-emerald-400' : 'bg-white/15'}`} />
              <span className="text-[11px] text-white/50">{name}</span>
            </div>
            <span className="text-[11px] text-white/60 font-mono">
              {['05:23', '06:45', '12:30', '15:48'][i]}
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: 'Dhikr Counter',
    titleAr: 'العداد الرقمي',
    bg: 'from-[#1a1408] to-[#0C0A09]',
    content: (
      <div className="flex flex-col items-center px-4 pt-8">
        <div className="h-2 w-16 bg-[#D4A574]/30 rounded-full mb-6" />
        <div className="w-28 h-28 rounded-full border-2 border-[#D4A574]/30 flex flex-col items-center justify-center mb-5">
          <span className="text-3xl font-bold text-white/80 font-mono">33</span>
          <span className="text-[10px] text-white/30 mt-0.5">of 33</span>
        </div>
        <div className="w-full h-1.5 bg-white/[0.06] rounded-full mb-4">
          <div className="h-full w-full bg-gradient-to-r from-emerald-500 to-[#D4A574] rounded-full" />
        </div>
        <div className="flex gap-3 mb-5">
          {['33', '99', '100', '∞'].map((n) => (
            <div key={n} className={`px-3 py-1 rounded-full text-[10px] ${n === '33' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/[0.05] text-white/30 border border-white/[0.06]'}`}>
              {n}
            </div>
          ))}
        </div>
        <div className="w-20 h-20 rounded-full bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center">
          <span className="font-[family-name:var(--font-amiri)] text-emerald-300/60 text-sm">سبحان الله</span>
        </div>
      </div>
    ),
  },
];

/* Float animation phases — each phone bobs at different timing */
const floatAnimations = [
  { y: [-8, 8, -8], duration: 6, delay: 0 },
  { y: [-6, 10, -6], duration: 7, delay: 1.2 },
  { y: [-10, 6, -10], duration: 5.5, delay: 0.6 },
  { y: [-7, 9, -7], duration: 6.5, delay: 1.8 },
];

const screenVariants = {
  hidden: { opacity: 0, y: 60, scale: 0.9 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      delay: i * 0.2,
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1] as any,
    },
  }),
} as any;

export function ScreenshotsSection() {
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section
      ref={ref}
      id="screenshots"
      className="relative py-28 sm:py-36 bg-[#0C0A09]/65 overflow-hidden"
      aria-label="App screenshots"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      {/* Background glow behind phone grid */}
      <div className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none">
        <div className="w-[700px] h-[500px] rounded-full bg-emerald-600/[0.04] blur-[150px]" />
        <div className="absolute w-[500px] h-[400px] rounded-full bg-[#D4A574]/[0.02] blur-[120px]" />
      </div>

      {/* Subtle diagonal grid pattern */}
      <div className="absolute inset-0 opacity-20 pointer-events-none" style={{
        backgroundImage: 'repeating-linear-gradient(135deg, transparent, transparent 80px, rgba(5,150,105,0.02) 80px, rgba(5,150,105,0.02) 81px)',
      }} />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        {/* Header */}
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
            Preview
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            Beautiful Design,{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              Powerful Features
            </span>
          </h2>
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl">
            كل شاشة صُممت بعناية لأفضل تجربة
          </p>
        </motion.div>

        {/* Phone mockups */}
        <div className="flex gap-6 overflow-x-auto pb-6 snap-x snap-mandatory scrollbar-hide md:grid md:grid-cols-4 md:overflow-visible md:pb-0 md:justify-items-center">
          {screens.map((screen, i) => {
            const float = floatAnimations[i];
            return (
              <motion.div
                key={screen.title}
                custom={i}
                variants={screenVariants}
                initial="hidden"
                animate={isInView ? 'visible' : 'hidden'}
                className="group flex-shrink-0 snap-center w-[220px] sm:w-[240px] flex flex-col items-center"
              >
                {/* Floating phone */}
                <motion.div
                  className="relative"
                  animate={isInView ? { y: float.y } : {}}
                  transition={{ duration: float.duration, delay: float.delay, repeat: Infinity, ease: 'easeInOut' }}
                >
                  {/* Phone frame */}
                  <div
                    className="relative bg-[#1C1917] rounded-[2.2rem] p-[7px] border border-white/[0.08] transition-all duration-500 group-hover:scale-[1.03]"
                    style={{
                      boxShadow: '0 20px 60px rgba(0,0,0,0.5), 0 0 40px rgba(16,185,129,0.05)',
                    }}
                  >
                    {/* Dynamic Island notch */}
                    <div className="absolute top-[9px] left-1/2 -translate-x-1/2 w-[90px] h-[24px] bg-[#1C1917] rounded-full z-10 flex items-center justify-center gap-2">
                      <div className="w-[8px] h-[8px] rounded-full bg-[#0a0a0a] border border-white/[0.06]" />
                    </div>

                    {/* Screen content */}
                    <div className={`relative rounded-[1.7rem] overflow-hidden bg-gradient-to-b ${screen.bg} h-[380px] sm:h-[420px]`}>
                      {/* Gradient overlay on screen */}
                      <div className="absolute inset-0 bg-gradient-to-b from-white/[0.03] via-transparent to-black/20 pointer-events-none z-[1]" />

                      {/* Status bar */}
                      <div className="relative z-[2] flex items-center justify-between px-6 pt-3 pb-1">
                        <span className="text-[9px] text-white/30 font-mono">9:41</span>
                        <div className="flex gap-1">
                          <div className="w-3 h-2 rounded-sm bg-white/15" />
                          <div className="w-3 h-2 rounded-sm bg-white/10" />
                        </div>
                      </div>
                      {screen.content}
                    </div>
                  </div>
                </motion.div>

                {/* Reflection effect below phone */}
                <div className="mt-1 overflow-hidden h-[80px] w-[90%] opacity-[0.12] blur-[1px] pointer-events-none" style={{ transform: 'scaleY(-1)' }}>
                  <div
                    className="bg-[#1C1917] rounded-[2.2rem] p-[7px] border border-white/[0.08] h-[380px] sm:h-[420px] w-[220px] sm:w-[240px]"
                    style={{ maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 100%)', WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.5) 0%, transparent 100%)' }}
                  >
                    <div className={`rounded-[1.7rem] overflow-hidden bg-gradient-to-b ${screen.bg} h-full`} />
                  </div>
                </div>

                {/* Label */}
                <p className="text-sm text-white/40 mt-2 group-hover:text-white/60 transition-colors duration-300">
                  {screen.title}
                </p>
                <p className="font-[family-name:var(--font-amiri)] text-xs text-[#D4A574]/30 mt-0.5 group-hover:text-[#D4A574]/50 transition-colors duration-300">
                  {screen.titleAr}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}