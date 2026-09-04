'use client';

import { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Info,
  BookOpen,
  Hash,
  Type,
  Clock,
  Sparkles,
  MapPin,
  X,
} from 'lucide-react';

import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';

import { getSurahByNumber, toArabicNumerals, surahs } from '@/data/surahs';
import { getSurahInfo } from '@/data/surah-info';
import { useQuranStore } from '@/stores/useQuranStore';
import { useT } from '@/lib/i18n';

interface SurahInfoPanelProps {
  surahNumber: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SurahInfoPanel({
  surahNumber,
  open,
  onOpenChange,
}: SurahInfoPanelProps) {
  const surah = getSurahByNumber(surahNumber);
  const info = getSurahInfo(surahNumber);
  const t = useT();

  const {
    setCurrentSurah,
    setCurrentView,
    setSidebarOpen,
    setCurrentSurahData,
    setTranslationData,
  } = useQuranStore();

  const isMeccan = surah?.revelationType === 'Meccan';

  const stats = useMemo(() => {
    if (!surah || !info) return [];
    return [
      {
        icon: BookOpen,
        value: toArabicNumerals(surah.numberOfAyahs),
        label: t('quran.ayahs'),
        color: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        icon: Info,
        value: toArabicNumerals(info.rukus ?? 0),
        label: t('quran.rukus'),
        color: 'text-teal-600 dark:text-teal-400',
      },
      {
        icon: Type,
        value: info.words
          ? info.words.toLocaleString()
          : '—',
        label: t('quran.words'),
        color: 'text-amber-600 dark:text-amber-400',
      },
      {
        icon: Hash,
        value: info.letters
          ? info.letters.toLocaleString()
          : '—',
        label: t('quran.letters'),
        color: 'text-emerald-600 dark:text-emerald-400',
      },
    ];
  }, [surah, info]);

  const handleStartReading = () => {
    setCurrentSurah(surahNumber);
    setCurrentSurahData(null);
    setTranslationData(null);
    setSidebarOpen(false);
    setCurrentView('reader');
    onOpenChange(false);
  };

  if (!surah) return null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        className="rounded-t-3xl max-h-[85dvh] p-0 overflow-hidden"
      >
        {/* ── Gradient Header ── */}
        <div className="relative bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-900 px-6 pb-6 pt-8">
          {/* Decorative subtle pattern overlay */}
          <div className="pointer-events-none absolute inset-0 opacity-[0.06]">
            <svg className="h-full w-full" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <pattern
                  id="info-pattern"
                  x="0"
                  y="0"
                  width="40"
                  height="40"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M20 0L40 20L20 40L0 20Z"
                    fill="none"
                    stroke="white"
                    strokeWidth="0.5"
                  />
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#info-pattern)" />
            </svg>
          </div>

          {/* Close button */}
          <button
            onClick={() => onOpenChange(false)}
            className="absolute top-4 right-4 z-10 rounded-full bg-white/10 p-2 text-white/80 backdrop-blur-sm transition-colors hover:bg-white/20 hover:text-white"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>

          {/* Arabic name */}
          <div className="relative flex flex-col items-center gap-1">
            <span className="text-3xl font-arabic leading-relaxed text-white drop-shadow-sm">
              {surah.name}
            </span>
            <span className="text-lg font-semibold text-emerald-100">
              {surah.englishName}
            </span>
            <span className="text-sm text-emerald-200/80">
              {surah.englishNameTranslation}
            </span>

            {/* Revelation badge */}
            <Badge
              variant="outline"
              className={`mt-2 border-0 text-xs font-medium ${
                isMeccan
                  ? 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-teal-500/20 text-teal-200 hover:bg-teal-500/30'
              }`}
            >
              <MapPin className="mr-1 size-3" />
              {isMeccan ? `مكية • ${t('quran.meccan')}` : `مدنية • ${t('quran.medinan')}`}
            </Badge>
          </div>

          {/* Accessibility hidden title for SheetTitle */}
          <SheetHeader className="sr-only">
            <SheetTitle>
              {surah.englishName} — {surah.englishNameTranslation}
            </SheetTitle>
          </SheetHeader>
        </div>

        {/* ── Scrollable Content ── */}
        <ScrollArea className="h-[calc(85dvh-220px)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={surahNumber}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="space-y-5 px-6 pb-28 pt-5"
            >
              {/* ── Stats Grid ── */}
              {info && (
                <div className="grid grid-cols-4 gap-3">
                  {stats.map((stat) => (
                    <div
                      key={stat.label}
                      className="flex flex-col items-center gap-1.5 rounded-2xl bg-muted/50 p-3"
                    >
                      <stat.icon className={`size-5 ${stat.color}`} />
                      <span className="text-base font-bold tabular-nums">
                        {stat.value}
                      </span>
                      <span className="text-[11px] font-medium text-muted-foreground">
                        {stat.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Period Badge ── */}
              {info?.period && (
                <div className="flex items-center gap-2">
                  <Clock className="size-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-sm font-medium text-muted-foreground">
                    {t('quran.period')}{' '}
                  </span>
                  <Badge
                    variant="secondary"
                    className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                  >
                    {info.period}
                  </Badge>
                </div>
              )}

              <Separator />

              {/* ── {t('quran.themeSummary')} ── */}
              {info?.themeSummary && (
                <motion.section
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1, duration: 0.3 }}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <Sparkles className="size-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-sm font-semibold text-foreground">
                      {t('quran.themeSummary')}
                    </h3>
                  </div>
                  <p className="border-l-[3px] border-l-emerald-500 bg-muted/30 pl-4 text-sm leading-relaxed text-muted-foreground rounded-r-lg pr-3 py-2">
                    {info.themeSummary}
                  </p>
                </motion.section>
              )}

              {/* ── {t('quran.keyTopics')} ── */}
              {info?.keyTopics && info.keyTopics.length > 0 && (
                <motion.section
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2, duration: 0.3 }}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <BookOpen className="size-4 text-teal-600 dark:text-teal-400" />
                    <h3 className="text-sm font-semibold text-foreground">
                      {t('quran.keyTopics')}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {info.keyTopics.map((topic, idx) => {
                      const variants = [
                        'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
                        'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300',
                        'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
                      ];
                      return (
                        <Badge
                          key={topic}
                          variant="outline"
                          className={`border-0 ${variants[idx % variants.length]}`}
                        >
                          {topic}
                        </Badge>
                      );
                    })}
                  </div>
                </motion.section>
              )}

              {/* ── Context ── */}
              {info?.context && (
                <motion.section
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.3 }}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <Info className="size-4 text-amber-600 dark:text-amber-400" />
                    <h3 className="text-sm font-semibold text-foreground">
                      Context
                    </h3>
                  </div>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {info.context}
                  </p>
                </motion.section>
              )}

              {/* ── Fallback when no info ── */}
              {!info && (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <Info className="size-8 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">
                    {t('quran.noSurahInfo')}
                  </p>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </ScrollArea>

        {/* ── Sticky Bottom: {t('quran.startReading')} Button ── */}
        <div className="absolute bottom-0 left-0 right-0 border-t bg-background/95 backdrop-blur-sm px-6 py-4">
          <Button
            onClick={handleStartReading}
            className="w-full rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-700 text-base font-semibold text-white shadow-lg shadow-emerald-600/20 transition-all hover:from-emerald-700 hover:to-emerald-800 hover:shadow-emerald-600/30 active:scale-[0.98]"
          >
            <BookOpen className="size-5" />
            {t('quran.startReading')}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}