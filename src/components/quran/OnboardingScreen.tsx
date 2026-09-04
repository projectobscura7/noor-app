'use client';

import { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, BarChart3, Sparkles, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface OnboardingScreenProps {
  onComplete: () => void;
}

interface SlideData {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  decoration?: React.ReactNode;
}

const slides: SlideData[] = [
  {
    title: 'Welcome to Al-Quran',
    subtitle: 'Your companion for reading, memorizing, and understanding the Noble Quran',
    icon: (
      <svg viewBox="0 0 120 120" className="w-28 h-28 sm:w-36 sm:h-36" fill="none">
        {/* Crescent moon */}
        <path
          d="M60 10C35.1 10 15 30.1 15 55C15 79.9 35.1 100 60 100C50 90 45 75 45 55C45 35 50 20 60 10Z"
          fill="white"
          fillOpacity="0.9"
        />
        {/* Star */}
        <path
          d="M85 30L88 40L98 40L90 46L93 56L85 50L77 56L80 46L72 40L82 40Z"
          fill="white"
          fillOpacity="0.9"
        />
        {/* Outer glow circle */}
        <circle cx="60" cy="55" r="50" stroke="white" strokeWidth="0.5" strokeOpacity="0.3" />
        <circle cx="60" cy="55" r="45" stroke="white" strokeWidth="0.3" strokeOpacity="0.2" />
      </svg>
    ),
  },
  {
    title: 'Read & Explore',
    subtitle: 'Access all 114 surahs with Arabic text, translations in 12 languages, and audio from 7 renowned reciters',
    icon: <BookOpen className="w-20 h-20 sm:w-24 sm:h-24 text-white" strokeWidth={1.5} />,
  },
  {
    title: 'Track Progress',
    subtitle: 'Monitor your reading streak, track completed surahs, and set daily reading goals',
    icon: <BarChart3 className="w-20 h-20 sm:w-24 sm:h-24 text-white" strokeWidth={1.5} />,
  },
  {
    title: 'Begin Your Journey',
    subtitle: 'Start with Al-Fatihah or explore the full index',
    icon: <Sparkles className="w-20 h-20 sm:w-24 sm:h-24 text-white" strokeWidth={1.5} />,
  },
];

const slideVariants = {
  enter: (direction: number) => ({
    x: direction > 0 ? 300 : -300,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction < 0 ? 300 : -300,
    opacity: 0,
  }),
};

function HexagonalBadge({ number }: { number: number }) {
  return (
    <div className="relative w-8 h-8">
      <svg viewBox="0 0 48 48" className="w-full h-full">
        <path
          d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          className="text-emerald-600/60 dark:text-emerald-500/40"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-foreground">
        {number}
      </span>
    </div>
  );
}

export default function OnboardingScreen({ onComplete }: OnboardingScreenProps) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [direction, setDirection] = useState(0);

  const isLastSlide = currentSlide === slides.length - 1;

  const handleNext = useCallback(() => {
    if (isLastSlide) {
      localStorage.setItem('quran-onboarding-done', 'true');
      onComplete();
    } else {
      setDirection(1);
      setCurrentSlide((prev) => prev + 1);
    }
  }, [isLastSlide, onComplete]);

  const handleSkip = useCallback(() => {
    localStorage.setItem('quran-onboarding-done', 'true');
    onComplete();
  }, [onComplete]);

  const handleBack = useCallback(() => {
    if (currentSlide > 0) {
      setDirection(-1);
      setCurrentSlide((prev) => prev - 1);
    }
  }, [currentSlide]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      className="fixed inset-0 z-50 bg-background flex flex-col"
    >
      {/* Skip Button */}
      <div className="flex justify-end p-4 sm:p-6">
        {!isLastSlide && (
          <Button
            variant="ghost"
            className="text-muted-foreground hover:text-foreground text-sm font-medium"
            onClick={handleSkip}
          >
            Skip
          </Button>
        )}
      </div>

      {/* Slides Container */}
      <div className="flex-1 flex flex-col items-center justify-center px-6 sm:px-8 overflow-hidden relative">
        {/* Islamic geometric pattern background (subtle) */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
        }} />

        <div className="w-full max-w-md relative z-10">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.div
              key={currentSlide}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className="flex flex-col items-center text-center"
            >
              {/* Decorative Icon Area */}
              <div className="relative mb-8 sm:mb-10">
                <div className="w-44 h-44 sm:w-52 sm:h-52 rounded-full bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 flex items-center justify-center shadow-lg shadow-emerald-500/25 relative overflow-hidden">
                  {/* Inner decorative ring */}
                  <div className="absolute inset-3 rounded-full border border-white/10" />
                  <div className="absolute inset-6 rounded-full border border-white/5" />
                  {slides[currentSlide].icon}
                </div>
                {/* Floating decorative elements */}
                {currentSlide === 0 && (
                  <>
                    <motion.div
                      animate={{ y: [-4, 4, -4], rotate: [0, 5, 0] }}
                      transition={{ repeat: Infinity, duration: 4, ease: 'easeInOut' }}
                      className="absolute -top-2 -right-2 w-6 h-6"
                    >
                      <HexagonalBadge number={1} />
                    </motion.div>
                    <motion.div
                      animate={{ y: [4, -4, 4], rotate: [0, -5, 0] }}
                      transition={{ repeat: Infinity, duration: 5, ease: 'easeInOut' }}
                      className="absolute -bottom-1 -left-3 w-6 h-6"
                    >
                      <HexagonalBadge number={114} />
                    </motion.div>
                  </>
                )}
              </div>

              {/* Title */}
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
                {slides[currentSlide].title}
              </h2>

              {/* Subtitle */}
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-xs">
                {slides[currentSlide].subtitle}
              </p>

              {/* Feature highlights for slide 1 */}
              {currentSlide === 0 && (
                <div className="flex flex-wrap justify-center gap-2 mt-6">
                  {['114 Surahs', '12 Languages', '7 Reciters', 'Bookmarks'].map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-medium"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="pb-8 sm:pb-12 px-6">
        <div className="max-w-md mx-auto">
          {/* Dot Indicators */}
          <div className="flex items-center justify-center gap-2 mb-6">
            {slides.map((_, index) => (
              <button
                key={index}
                onClick={() => {
                  setDirection(index > currentSlide ? 1 : -1);
                  setCurrentSlide(index);
                }}
                className="relative group"
                aria-label={`Go to slide ${index + 1}`}
              >
                <span
                  className={`block rounded-full transition-all duration-300 ${
                    index === currentSlide
                      ? 'w-6 h-2 bg-emerald-600 dark:bg-emerald-400'
                      : 'w-2 h-2 bg-muted-foreground/25 group-hover:bg-muted-foreground/40'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            {currentSlide > 0 && (
              <Button
                variant="outline"
                className="flex-1 h-12 rounded-xl border-border/50"
                onClick={handleBack}
              >
                Back
              </Button>
            )}
            <Button
              className={`flex-1 h-12 rounded-xl font-semibold ${
                isLastSlide
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white'
              }`}
              onClick={handleNext}
            >
              {isLastSlide ? (
                'Get Started'
              ) : (
                <span className="flex items-center gap-2">
                  Next
                  <ChevronRight className="h-4 w-4" />
                </span>
              )}
            </Button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}