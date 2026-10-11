'use client';

import { useEffect, useState } from 'react';
import { Star, Quote, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Reveal } from './Reveal';

interface Testimonial {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  content: string;
  rating: number;
}

const testimonials: Testimonial[] = [
  {
    id: '1',
    name: 'Ahmed Hassan',
    role: 'Software Engineer',
    content: 'Noor has transformed my daily worship routine. The prayer time notifications are incredibly accurate, and the Quran reader with multiple translations is beautifully designed.',
    rating: 5,
  },
  {
    id: '2',
    name: 'Fatima Al-Zahra',
    role: 'Medical Student',
    content: 'The dhikr counter helps me stay consistent with my morning and evening adhkar. I love how it works offline and the dark mode is easy on the eyes during late-night study sessions.',
    rating: 5,
  },
  {
    id: '3',
    name: 'Omar Abdullah',
    role: 'Teacher',
    content: 'Finally an Islamic app that respects user privacy and works completely offline. The Qibla compass is precise, and the curated ebook library has been a great resource for my classes.',
    rating: 5,
  },
  {
    id: '4',
    name: 'Aisha Rahman',
    role: 'Graphic Designer',
    content: 'The attention to detail in the Arabic typography and Tajweed coloring is remarkable. It feels like reading a real mushaf. The prayer log feature keeps me accountable.',
    rating: 5,
  },
  {
    id: '5',
    name: 'Yusuf Khan',
    role: 'Entrepreneur',
    content: 'Noor replaced three different apps for me. Prayer times, Quran, and dhikr all in one place with a beautiful interface. The Hijri calendar with Islamic events is a nice touch.',
    rating: 5,
  },
  {
    id: '6',
    name: 'Khadija Noor',
    role: 'University Student',
    content: 'As someone learning Arabic, the word-by-word translation and audio playback have been invaluable. The app is free with no ads — truly a gift to the ummah.',
    rating: 5,
  },
];

export function TestimonialsSection() {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [itemsPerView, setItemsPerView] = useState(3);

  // Keep the number of visible slides in sync with the breakpoint
  // (cards are w-full / sm:w-1/2 / lg:w-1/3)
  useEffect(() => {
    const lg = window.matchMedia('(min-width: 1024px)');
    const sm = window.matchMedia('(min-width: 640px)');
    const update = () => setItemsPerView(lg.matches ? 3 : sm.matches ? 2 : 1);
    update();
    lg.addEventListener('change', update);
    sm.addEventListener('change', update);
    return () => {
      lg.removeEventListener('change', update);
      sm.removeEventListener('change', update);
    };
  }, []);

  const maxIndex = Math.max(0, testimonials.length - itemsPerView);

  // Clamp the active slide when the breakpoint (and therefore maxIndex) changes
  useEffect(() => {
    setCurrentIndex((prev) => Math.min(prev, maxIndex));
  }, [maxIndex]);

  const next = () => {
    setCurrentIndex((prev) => (prev >= maxIndex ? 0 : prev + 1));
  };

  const prev = () => {
    setCurrentIndex((prev) => (prev <= 0 ? maxIndex : prev - 1));
  };

  return (
    <section id="testimonials" className="relative py-24 sm:py-32" aria-label="Testimonials">
      {/* Section dividers — same treatment as the neighboring sections */}
      <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-emerald-500/20 to-transparent" />

      <div className="relative z-10 max-w-6xl mx-auto px-6">
        <Reveal className="text-center mb-16">
          <span className="inline-block px-4 py-1.5 text-xs font-medium text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 rounded-full mb-5 tracking-wide">
            Trusted by 100,000+ Muslims worldwide
          </span>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight text-white mb-4">
            What our community says
          </h2>
          <p className="text-lg text-white/40 max-w-2xl mx-auto">
            Join thousands of Muslims who have made Noor their daily companion for worship and learning.
          </p>
        </Reveal>

        <Reveal delay={0.15}>
          <div className="relative">
            <div className="overflow-hidden">
              {/* Slides are exactly 100/itemsPerView% wide with no flex gap,
                  so each translateX step lands precisely on the next card */}
              <div
                className="flex transition-transform duration-500 ease-out will-change-transform"
                style={{ transform: `translateX(-${currentIndex * (100 / itemsPerView)}%)` }}
              >
                {testimonials.map((testimonial) => (
                  <div
                    key={testimonial.id}
                    className="flex-shrink-0 w-full sm:w-1/2 lg:w-1/3 px-3"
                  >
                    <TestimonialCard testimonial={testimonial} />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-center gap-4 mt-10">
              <Button
                variant="outline"
                size="icon"
                onClick={prev}
                disabled={currentIndex === 0}
                aria-label="Previous testimonial"
                className="h-12 w-12 border-white/10 bg-white/[0.03] text-white/60 hover:text-white hover:border-white/20"
              >
                <ChevronLeft className="w-5 h-5" />
              </Button>
              <div className="flex items-center gap-2">
                {Array.from({ length: maxIndex + 1 }).map((_, i) => (
                  <button
                    key={i}
                    onClick={() => setCurrentIndex(i)}
                    className={`h-2.5 rounded-full transition-all duration-300 ${
                      i === currentIndex
                        ? 'bg-emerald-500 w-8'
                        : 'bg-white/20 hover:bg-white/40 w-2.5'
                    }`}
                    aria-label={`Go to testimonial group ${i + 1}`}
                    aria-current={i === currentIndex}
                  />
                ))}
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={next}
                disabled={currentIndex >= maxIndex}
                aria-label="Next testimonial"
                className="h-12 w-12 border-white/10 bg-white/[0.03] text-white/60 hover:text-white hover:border-white/20"
              >
                <ChevronRight className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.1} className="mt-16 text-center">
          <div className="flex items-center justify-center gap-8 text-sm text-white/40">
            <span className="flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-current" />
              <span>4.8/5</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-current" />
              <span>1250+ reviews</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Star className="w-4 h-4 text-amber-500 fill-current" />
              <span>100K+ downloads</span>
            </span>
          </div>
        </Reveal>
      </div>

      {/* Section divider - bottom */}
      <div className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#D4A574]/10 to-transparent" />
    </section>
  );
}

function TestimonialCard({ testimonial }: { testimonial: Testimonial }) {
  return (
    <div className="h-full bg-white/[0.02] border border-white/[0.06] backdrop-blur-sm rounded-2xl p-6 transition-all duration-500 hover:border-white/[0.12] hover:shadow-2xl hover:shadow-emerald-500/5">
      <div className="flex items-center gap-1 mb-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={`w-5 h-5 ${
              i < testimonial.rating
                ? 'text-amber-400 fill-current'
                : 'text-white/15'
            }`}
          />
        ))}
      </div>
      <Quote className="w-8 h-8 text-emerald-500/20 mb-4" />
      <p className="text-white/50 mb-6 leading-relaxed text-sm">
        &ldquo;{testimonial.content}&rdquo;
      </p>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/20 flex items-center justify-center text-emerald-400 font-semibold">
          {testimonial.name.charAt(0)}
        </div>
        <div>
          <p className="font-medium text-white">{testimonial.name}</p>
          <p className="text-sm text-white/40">{testimonial.role}</p>
        </div>
      </div>
    </div>
  );
}