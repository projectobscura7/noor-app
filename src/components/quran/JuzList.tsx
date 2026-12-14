'use client';

import { useMemo } from 'react';
import { CardButton } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { useQuranStore } from '@/stores/useQuranStore';
import { juzData, getSurahByNumber, getJuzForVerse } from '@/data/surahs';
import { useT } from '@/lib/i18n';
import { BookOpen, ChevronRight, MapPin, CheckCircle2, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

/** Compute total ayahs in a single juz */
function getJuzVerseCount(juz: (typeof juzData)[number]): number {
  let total = 0;
  for (let s = juz.ayahStart.surah; s <= juz.ayahEnd.surah; s++) {
    const info = getSurahByNumber(s);
    if (!info) continue;
    const startA = s === juz.ayahStart.surah ? juz.ayahStart.ayah : 1;
    const endA = s === juz.ayahEnd.surah ? juz.ayahEnd.ayah : info.numberOfAyahs;
    total += endA - startA + 1;
  }
  return total;
}

function getStatusBadge(progress: number, t: (key: string) => string) {
  if (progress >= 100) return { label: t('common.done'), variant: 'default' as const, className: 'bg-emerald-600 text-white hover:bg-emerald-600' };
  if (progress > 0) return { label: t('quran.inProgress'), variant: 'secondary' as const, className: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 hover:bg-amber-100' };
  return { label: '—', variant: 'outline' as const, className: 'text-muted-foreground border-muted' };
}

function getNumberBoxClass(progress: number): string {
  if (progress >= 100) return 'bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-md shadow-emerald-200/50 dark:shadow-emerald-900/50';
  if (progress > 50) return 'bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-emerald-900/40 dark:to-teal-900/30';
  if (progress > 0) return 'bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-900/30 dark:to-orange-900/20';
  return 'bg-gradient-to-br from-muted/80 to-muted/60 dark:from-muted/50 dark:to-muted/30';
}

function getNumberTextClass(progress: number): string {
  if (progress >= 100) return 'text-white';
  if (progress > 50) return 'text-emerald-700 dark:text-emerald-300';
  if (progress > 0) return 'text-amber-700 dark:text-amber-300';
  return 'text-muted-foreground';
}

export default function JuzList() {
  const t = useT();
  const {
    setCurrentSurah,
    setCurrentView,
    setPendingScrollAyah,
    setSidebarOpen,
    readVerses,
    lastReadSurah,
    lastReadAyah,
  } = useQuranStore();

  // Compute per-juz progress
  const juzProgress = useMemo(() => {
    const progress: Record<number, number> = {};
    for (const juz of juzData.slice(0, 30)) {
      let juzRead = 0;
      let juzTotal = 0;
      for (let s = juz.ayahStart.surah; s <= juz.ayahEnd.surah; s++) {
        const surahInfo = getSurahByNumber(s);
        if (!surahInfo) continue;
        const startAyah = s === juz.ayahStart.surah ? juz.ayahStart.ayah : 1;
        const endAyah = s === juz.ayahEnd.surah ? juz.ayahEnd.ayah : surahInfo.numberOfAyahs;
        for (let a = startAyah; a <= endAyah; a++) {
          juzTotal++;
          if (readVerses.includes(`${s}:${a}`)) juzRead++;
        }
      }
      progress[juz.number] = juzTotal > 0 ? Math.round((juzRead / juzTotal) * 100) : 0;
    }
    return progress;
  }, [readVerses]);

  // Overall stats
  const completedCount = useMemo(() => {
    return Object.values(juzProgress).filter(p => p >= 100).length;
  }, [juzProgress]);

  const overallProgress = useMemo(() => {
    return Math.round((completedCount / 30) * 100);
  }, [completedCount]);

  // Last-read position: which juz contains the last-read verse?
  const lastReadJuz = useMemo(() => {
    if (lastReadSurah == null || lastReadAyah == null) return null;
    return getJuzForVerse(lastReadSurah, lastReadAyah);
  }, [lastReadSurah, lastReadAyah]);

  // Check if a juz contains the last-read position
  const isJuzLastRead = (juz: (typeof juzData)[number]) => {
    if (lastReadSurah == null || lastReadAyah == null) return false;
    if (lastReadJuz !== juz.number) return false;
    return true;
  };

  // Verse count per juz
  const juzVerseCounts = useMemo(() => {
    const counts: Record<number, number> = {};
    for (const juz of juzData.slice(0, 30)) {
      counts[juz.number] = getJuzVerseCount(juz);
    }
    return counts;
  }, []);

  const handleJuzClick = (juzNum: number, startSurah: number, startAyah: number) => {
    setCurrentSurah(startSurah);
    setPendingScrollAyah({ surah: startSurah, ayah: startAyah });
    setCurrentView('reader');
    setSidebarOpen(false);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ═══════════ SINGLE SCROLLABLE CONTAINER ═══════════ */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      {/* ═══════════ HERO SECTION ═══════════ */}
      <div className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-5 lg:pt-6 pb-7 text-white relative overflow-hidden">
        {/* Subtle Islamic geometric pattern overlay */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />
        {/* Gradient depth overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none" />
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
          <div className="flex items-center gap-3 mb-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold">{t('quran.juzList')}</h1>
              <p className="text-cyan-100 text-sm sm:text-base">30 {t('quran.juz')} · {t('quran.partsOfQuran')}</p>
            </div>
            <span className="text-2xl sm:text-3xl font-bold font-arabic text-white/30 ml-auto" dir="rtl">الأجزاء</span>
          </div>
          <div className="grid grid-cols-4 gap-2 mt-4">
            <div className="bg-gradient-to-br from-[#1a2e3d] to-[#142535] rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-bold">30</p>
              <p className="text-[10px] text-cyan-200/80">{t('quran.juz')}</p>
            </div>
            <div className="bg-gradient-to-br from-[#1a2e3d] to-[#142535] rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-bold">60</p>
              <p className="text-[10px] text-cyan-200/80">{t('quran.hizb')}</p>
            </div>
            <div className="bg-gradient-to-br from-[#1a2e3d] to-[#142535] rounded-xl px-3 py-2 text-center">
              <p className="text-lg font-bold">240</p>
              <p className="text-[10px] text-cyan-200/80">{t('quran.rub')}</p>
            </div>
            <div className="bg-gradient-to-br from-[#1a2e3d] to-[#142535] rounded-xl px-3 py-2 text-center ring-1 ring-white/10">
              <p className="text-lg font-bold">{completedCount}</p>
              <p className="text-[10px] text-cyan-200/80">{t('common.done')}</p>
            </div>
          </div>
          {/* Overall Juz progress bar */}
          <div className="mt-4">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-xs text-cyan-200/80">{t('quran.readingProgress')}</span>
              <span className="text-xs font-semibold text-cyan-100">{overallProgress}%</span>
            </div>
            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <motion.div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-teal-300"
                initial={{ width: 0 }}
                animate={{ width: `${overallProgress}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-4">

          {/* Juz Overview Dots */}
          <div className="bg-card border border-border/40 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-sm font-semibold">30 {t('quran.juz')} {t('quran.readingProgress')}</h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {juzData.slice(0, 30).map((juz) => {
                const p = juzProgress[juz.number] ?? 0;
                const isLast = lastReadJuz === juz.number;
                let dotClass = 'bg-muted-foreground/20'; // not started
                if (p >= 100) dotClass = 'bg-emerald-500';
                else if (p > 0) dotClass = 'bg-amber-400';
                return (
                  <div key={juz.number} className="flex flex-col items-center gap-1" title={t('quran.juzProgressTitle', { number: juz.number, percent: p })}>
                    <div
                      className={`juz-dot ${dotClass} ${isLast ? 'ring-2 ring-emerald-400 ring-offset-1 ring-offset-background' : ''}`}
                    />
                    <span className="text-[8px] text-muted-foreground">{juz.number}</span>
                  </div>
                );
              })}
            </div>
            {/* Legend */}
            <div className="flex items-center gap-4 mt-3 pt-2 border-t border-border/30">
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                <span className="text-[10px] text-muted-foreground">{t('quran.complete')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-amber-400" />
                <span className="text-[10px] text-muted-foreground">{t('quran.inProgress')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="w-2 h-2 rounded-full bg-muted-foreground/20" />
                <span className="text-[10px] text-muted-foreground">{t('quran.notStarted')}</span>
              </div>
            </div>
          </div>

          {/* Juz Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {juzData.slice(0, 30).map((juz, index) => {
            const startSurah = getSurahByNumber(juz.ayahStart.surah);
            const endSurah = getSurahByNumber(juz.ayahEnd.surah);
            const surahCount = juz.surahNumbers.length;
            const surahNames = juz.surahNumbers.slice(0, 3).map(n => getSurahByNumber(n)?.name).filter(Boolean);
            const moreCount = surahCount > 3 ? surahCount - 3 : 0;
            const progress = juzProgress[juz.number] ?? 0;
            const verseCount = juzVerseCounts[juz.number] ?? 0;
            const status = getStatusBadge(progress, t);
            const isHere = isJuzLastRead(juz);

            return (
              <motion.div
                key={juz.number}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.03, ease: 'easeOut' }}
              >
                <CardButton
                  className="group cursor-pointer hover:shadow-md hover:border-emerald-200/60 dark:hover:border-emerald-800/40 transition-all duration-200 border-border/40 quran-card-hover"
                  onClick={() => handleJuzClick(juz.number, juz.ayahStart.surah, juz.ayahStart.ayah)}
                >
                  <div className="flex items-center gap-3 p-3.5">
                    {/* Juz Number — color-coded by progress */}
                    <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center relative ${getNumberBoxClass(progress)}`}>
                      <span className={`text-lg font-bold ${getNumberTextClass(progress)}`}>{juz.number}</span>
                      {progress >= 100 && (
                        <CheckCircle2 className="absolute -top-1 -right-1 h-4 w-4 text-emerald-600 dark:text-emerald-400 drop-shadow-sm" />
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-semibold truncate">
                          {startSurah?.englishName} {startSurah?.number !== endSurah?.number ? `— ${endSurah?.englishName}` : ''}
                        </p>
                        <Badge variant="outline" className={`text-[9px] px-1.5 py-0 h-4 font-medium border-current/20 ${status.className}`}>
                          {status.label}
                        </Badge>
                      </div>

                      {/* Verse range */}
                      <p className="text-[11px] text-muted-foreground">
                        {juz.ayahStart.surah}:{juz.ayahStart.ayah} → {juz.ayahEnd.surah}:{juz.ayahEnd.ayah}
                        <span className="text-muted-foreground/50"> {t('quran.juzVerseCount', { count: verseCount })}</span>
                      </p>

                      {/* Progress bar */}
                      {progress > 0 && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                progress >= 100
                                  ? 'bg-emerald-500'
                                  : progress > 50
                                    ? 'bg-emerald-400/70'
                                    : 'bg-amber-400/70'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                          <span className={`text-[9px] font-medium ${progress >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                            {progress >= 100 ? '✓' : `${progress}%`}
                          </span>
                        </div>
                      )}

                      {/* Last-read indicator */}
                      {isHere && (
                        <div className="flex items-center gap-1 mt-1.5 text-emerald-600 dark:text-emerald-400">
                          <MapPin className="h-3 w-3" />
                          <span className="text-[10px] font-medium">{t('quran.youAreHere', { ref: `${lastReadSurah}:${lastReadAyah}` })}</span>
                        </div>
                      )}

                      {/* Surah name tags */}
                      <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                        {surahNames.map((name, i) => (
                          <span key={i} className="text-[10px] font-arabic text-muted-foreground/70 bg-muted/60 px-1.5 py-0.5 rounded" dir="rtl">
                            {name}
                          </span>
                        ))}
                        {moreCount > 0 && (
                          <span className="text-[10px] text-muted-foreground/50">
                            {t('quran.moreCount', { count: moreCount })}
                          </span>
                        )}
                      </div>
                    </div>

                    <ChevronRight className="h-4 w-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors flex-shrink-0" />
                  </div>
                </CardButton>
              </motion.div>
            );
          })}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
