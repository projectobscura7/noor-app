'use client';

import { useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { BookOpen, Moon, Sparkles, Compass, Library, Calendar } from 'lucide-react';
import { useTranslations } from 'next-intl';

function FeatureCard({ feature, index, isInView }: { feature: any; index: number; isInView: boolean }) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const Icon = feature.icon;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: y * -10, y: x * 10 });
  };

  const handleMouseLeave = () => setTilt({ x: 0, y: 0 });

  return (
    <motion.div
      custom={index}
      initial={{ opacity: 0, y: 50, rotateX: 10 }}
      animate={isInView ? { opacity: 1, y: 0, rotateX: 0 } : {}}
      transition={{
        delay: index * 0.12,
        duration: 0.7,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="h-full"
    >
      {/* Tilt wrapper — keeps hover transform separate from the entrance animation
          so framer-motion's per-frame transform writes never fight a CSS transition */}
      <div
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={{
          perspective: 1000,
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
          transition: 'transform 0.3s ease-out',
          height: '100%',
        }}
        className={`group relative rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm p-7 sm:p-8 transition-all duration-500 hover:-translate-y-2 hover:shadow-2xl ${feature.borderColor} ${feature.glowColor}`}
      >
      {/* Animated gradient border on hover */}
      <div className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none p-px">
        <div className="w-full h-full rounded-2xl bg-gradient-to-br from-white/10 via-transparent to-white/5" />
      </div>

      {/* Background glow */}
      <div className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${feature.gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none`} />

      <div className="relative z-10">
        {/* Icon with animated ring */}
        <div className="relative w-14 h-14 mb-6">
          <motion.div
            className="absolute inset-0 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
            style={{ background: `radial-gradient(circle, currentColor 0%, transparent 70%)` }}
            animate={{ scale: [1, 1.3, 1] }}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div className="relative w-14 h-14 rounded-2xl bg-white/[0.04] border border-white/[0.08] flex items-center justify-center group-hover:border-white/[0.15] transition-all duration-500">
            <Icon className={`w-7 h-7 ${feature.iconColor} transition-transform duration-500 group-hover:scale-110`} />
          </div>
        </div>

        {/* Title */}
        <h3 className="text-lg font-bold text-white mb-1 group-hover:text-white transition-colors duration-300">
          {feature.title}
        </h3>

        {/* Arabic title */}
        <p className="font-[family-name:var(--font-amiri)] text-sm text-[#D4A574]/40 mb-3 group-hover:text-[#D4A574]/60 transition-colors duration-500">
          {feature.titleAr}
        </p>

        {/* Description */}
        <p className="text-sm text-white/35 leading-relaxed group-hover:text-white/55 transition-colors duration-500">
          {feature.description}
        </p>

        {/* Bottom accent line */}
        <div className={`mt-6 h-px bg-gradient-to-r ${feature.gradient.replace('/20', '/40').replace('/10', '/20')} opacity-0 group-hover:opacity-100 transition-opacity duration-500`} />
      </div>
      </div>
    </motion.div>
  );
}

export function FeaturesSection({ t }: { t: any }) {
  const features = [
    {
      icon: BookOpen,
      title: t.quran?.title || 'Quran Reader',
      titleAr: 'القرآن الكريم',
      description: t.quran?.description || 'Read the Holy Quran with multiple translations, audio recitation, and word-by-word analysis.',
      gradient: 'from-emerald-500/20 to-teal-500/10',
      iconColor: 'text-emerald-400',
      borderColor: 'hover:border-emerald-500/30',
      glowColor: 'group-hover:shadow-emerald-500/10',
    },
    {
      icon: Moon,
      title: t.prayerTimes?.title || 'Prayer Times',
      titleAr: 'مواقيت الصلاة',
      description: t.prayerTimes?.description || 'Accurate prayer times based on your location with beautiful adhan notifications.',
      gradient: 'from-indigo-500/20 to-violet-500/10',
      iconColor: 'text-indigo-400',
      borderColor: 'hover:border-indigo-500/30',
      glowColor: 'group-hover:shadow-indigo-500/10',
    },
    {
      icon: Sparkles,
      title: t.dhikr?.title || 'Dhikr Counter',
      titleAr: 'العداد الرقمي',
      description: t.dhikr?.description || 'Digital tasbih counter with multiple dhikr types and daily tracking.',
      gradient: 'from-amber-500/20 to-orange-500/10',
      iconColor: 'text-amber-400',
      borderColor: 'hover:border-amber-500/30',
      glowColor: 'group-hover:shadow-amber-500/10',
    },
    {
      icon: Compass,
      title: t.qibla?.title || 'Qibla Compass',
      titleAr: 'بوصلة القبلة',
      description: t.qibla?.description || 'Find the exact Qibla direction wherever you are in the world.',
      gradient: 'from-cyan-500/20 to-sky-500/10',
      iconColor: 'text-cyan-400',
      borderColor: 'hover:border-cyan-500/30',
      glowColor: 'group-hover:shadow-cyan-500/10',
    },
    {
      icon: Library,
      title: t.ebooks?.title || 'Islamic Library',
      titleAr: 'المكتبة الإسلامية',
      description: t.ebooks?.description || 'Curated collection of Islamic ebooks and resources.',
      gradient: 'from-rose-500/20 to-pink-500/10',
      iconColor: 'text-rose-400',
      borderColor: 'hover:border-rose-500/30',
      glowColor: 'group-hover:shadow-rose-500/10',
    },
    {
      icon: Calendar,
      title: t.calendar?.title || 'Hijri Calendar',
      titleAr: 'التقويم الهجري',
      description: t.calendar?.description || 'Islamic calendar with important dates and events.',
      gradient: 'from-teal-500/20 to-emerald-500/10',
      iconColor: 'text-teal-400',
      borderColor: 'hover:border-teal-500/30',
      glowColor: 'group-hover:shadow-teal-500/10',
    },
  ];

  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section
      ref={ref}
      id="features"
      className="relative py-28 sm:py-36 bg-[#0C0A09]/65 overflow-hidden"
      aria-label="Features"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      {/* Background accent */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full bg-emerald-600/[0.03] blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-6">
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
            {t.title || 'Features'}
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            {t.subtitle || 'Everything You Need'}
          </h2>
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl">
            كل ما تحتاجه في مكان واحد
          </p>
        </motion.div>

        {/* Feature cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {features.map((feature, i) => (
            <FeatureCard key={feature.title} feature={feature} index={i} isInView={isInView} />
          ))}
        </div>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}