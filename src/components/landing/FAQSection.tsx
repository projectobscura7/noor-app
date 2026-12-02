'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { useTranslations } from 'next-intl';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const faqKeys = ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'] as const;

/* Simple SVG Islamic geometric pattern as watermark */
function IslamicPatternWatermark() {
  return (
    <svg
      className="absolute inset-0 w-full h-full opacity-[0.02] pointer-events-none select-none"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id="islamicPattern" x="0" y="0" width="120" height="120" patternUnits="userSpaceOnUse">
          {/* 8-pointed star */}
          <polygon
            points="60,20 70,45 95,45 75,60 82,85 60,70 38,85 45,60 25,45 50,45"
            fill="none"
            stroke="rgba(212,165,116,1)"
            strokeWidth="0.5"
          />
          {/* Inner diamond */}
          <polygon
            points="60,35 68,52 60,70 52,52"
            fill="none"
            stroke="rgba(16,185,129,1)"
            strokeWidth="0.3"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#islamicPattern)" />
    </svg>
  );
}

export function FAQSection() {
  const t = useTranslations('home.faq');
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section
      ref={ref}
      id="faq"
      className="relative py-28 sm:py-36 overflow-hidden"
      aria-label={t('title')}
    >
      {/* Background accents */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/3 right-0 w-[400px] h-[400px] rounded-full bg-emerald-600/[0.02] blur-[120px]" />
        <div className="absolute bottom-1/4 left-0 w-[350px] h-[350px] rounded-full bg-[#D4A574]/[0.02] blur-[100px]" />
      </div>

      {/* Islamic pattern watermark */}
      <IslamicPatternWatermark />

      <div className="relative z-10 max-w-2xl mx-auto px-6">
        {/* Header */}
        <motion.div
          className="text-center mb-14 sm:mb-18"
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
            {t('kicker')}
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            {t('title')}
          </h2>
        </motion.div>

        {/* Accordion */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.25 }}
        >
          <Accordion type="single" collapsible className="w-full space-y-3">
            {faqKeys.map((key, i) => (
              <AccordionItem
                key={key}
                value={`faq-${i}`}
                className="group relative rounded-xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm overflow-hidden data-[state=open]:border-white/[0.12] transition-colors duration-300"
                style={{
                  boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
                }}
              >
                {/* Animated gradient left border on active */}
                <div
                  className="absolute start-0 top-0 bottom-0 w-[3px] rounded-s-xl opacity-0 group-data-[state=open]:opacity-100 transition-opacity duration-500"
                  style={{
                    background: 'linear-gradient(180deg, #059669, #D4A574)',
                  }}
                />
                {/* Subtle glow behind active item */}
                <div className="absolute start-0 top-0 bottom-0 w-20 opacity-0 group-data-[state=open]:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{
                    background: 'linear-gradient(90deg, rgba(16,185,129,0.06), transparent)',
                  }}
                />
                <AccordionTrigger className="text-white/70 hover:text-white hover:no-underline text-start text-sm sm:text-base font-medium py-5 px-5 ps-6 transition-colors duration-300 [&>svg]:text-[#D4A574]/50 [&>svg]:data-[state=open]:text-[#D4A574]/80">
                  {t(`${key}.question`)}
                </AccordionTrigger>
                <AccordionContent className="text-white/35 text-sm leading-relaxed px-5 ps-6 pb-5">
                  {t(`${key}.answer`)}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </motion.div>
      </div>
    </section>
  );
}