'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

const faqs = [
  {
    question: 'What is Noor and how is it different from other Islamic apps?',
    answer:
      'Noor is a Progressive Web App (PWA) that combines Quran reading with translations, prayer times, dhikr counter, Qibla compass, and an Islamic library — all in one beautifully designed app. Unlike native apps, you don\'t need to visit an app store; just open it in your browser and install it to your home screen.',
  },
  {
    question: 'Does Noor work offline?',
    answer:
      'Yes! Once installed as a PWA, Noor caches essential data and works offline. Your prayer times, dhikr progress, and previously loaded Quran pages remain accessible without an internet connection.',
  },
  {
    question: 'How do I install Noor on my device?',
    answer:
      'On Android, tap the "Install App" button or use your browser\'s "Add to Home Screen" menu. On iOS (Safari), tap the Share button and select "Add to Home Screen." On desktop Chrome/Edge, click the install icon in the address bar.',
  },
  {
    question: 'Is Noor completely free?',
    answer:
      'Yes, Noor is 100% free with no ads, no subscriptions, and no hidden fees. It is built as a service to the Ummah and will always remain free.',
  },
  {
    question: 'Which Quran translations are available?',
    answer:
      'Noor offers multiple English translations including Sahih International, Yusuf Ali, Pickthall, and more. Arabic Uthmani text is always displayed alongside translations for a complete reading experience.',
  },
  {
    question: 'How accurate are the prayer times?',
    answer:
      'Prayer times are calculated using your device\'s GPS location with multiple calculation methods supported (MWL, ISNA, Egyptian, etc.). You can also manually set your location in the settings for maximum accuracy.',
  },
];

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
  const ref = useRef<HTMLElement>(null);
  const isInView = useInView(ref, { once: true, margin: '-80px' });

  return (
    <section
      ref={ref}
      id="faq"
      className="relative py-28 sm:py-36 bg-[#0C0A09]/65 overflow-hidden"
      aria-label="Frequently asked questions"
    >
      {/* Section divider - top */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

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
            FAQ
          </motion.span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-4">
            Frequently Asked{' '}
            <span className="bg-gradient-to-r from-emerald-400 to-[#D4A574] bg-clip-text text-transparent">
              Questions
            </span>
          </h2>
          <p className="font-[family-name:var(--font-amiri)] text-[#D4A574]/60 text-xl sm:text-2xl">
            كل ما تحتاج معرفته
          </p>
        </motion.div>

        {/* Accordion */}
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={isInView ? { opacity: 1, y: 0 } : {}}
          transition={{ duration: 0.7, delay: 0.25 }}
        >
          <Accordion type="single" collapsible className="w-full space-y-3">
            {faqs.map((faq, i) => (
              <AccordionItem
                key={i}
                value={`faq-${i}`}
                className="group relative rounded-xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm overflow-hidden data-[state=open]:border-white/[0.12] transition-colors duration-300"
                style={{
                  boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
                }}
              >
                {/* Animated gradient left border on active */}
                <div
                  className="absolute left-0 top-0 bottom-0 w-[3px] rounded-l-xl opacity-0 group-data-[state=open]:opacity-100 transition-opacity duration-500"
                  style={{
                    background: 'linear-gradient(180deg, #059669, #D4A574)',
                  }}
                />
                {/* Subtle glow behind active item */}
                <div className="absolute left-0 top-0 bottom-0 w-20 opacity-0 group-data-[state=open]:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{
                    background: 'linear-gradient(90deg, rgba(16,185,129,0.06), transparent)',
                  }}
                />
                <AccordionTrigger className="text-white/70 hover:text-white hover:no-underline text-left text-sm sm:text-base font-medium py-5 px-5 pl-6 transition-colors duration-300 [&>svg]:text-[#D4A574]/50 [&>svg]:data-[state=open]:text-[#D4A574]/80">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-white/35 text-sm leading-relaxed px-5 pl-6 pb-5">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </motion.div>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}