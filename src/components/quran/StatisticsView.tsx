'use client';

import { useMemo } from 'react';
import { BookOpen, TrendingUp, Award, Target, Star, Clock, Flame, Calendar, Brain } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useQuranStore } from '@/stores/useQuranStore';
import { surahs, getSurahByNumber, juzData } from '@/data/surahs';
import { loadMemorizationProgress, summarizeMemorization } from '@/lib/memorization-progress';
import { useT, useLocale } from '@/lib/i18n';

// ─── Circular Progress Ring ─────────────────────────────────────────
function CircularProgressRing({ percent }: { percent: number }) {
  const t = useT();
  const radius = 50;
  const stroke = 8;
  const normalizedRadius = radius - stroke / 2;
  const circumference = 2 * Math.PI * normalizedRadius;
  const strokeDashoffset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={120} height={120} viewBox={`0 0 ${radius * 2} ${radius * 2}`} className="transform -rotate-90">
        <defs>
          <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#059669" />
            <stop offset="100%" stopColor="#34d399" />
          </linearGradient>
        </defs>
        {/* Track */}
        <circle
          cx={radius}
          cy={radius}
          r={normalizedRadius}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={stroke}
        />
        {/* Fill */}
        <circle
          cx={radius}
          cy={radius}
          r={normalizedRadius}
          fill="none"
          stroke="url(#progressGradient)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold leading-none">{percent}%</span>
        <span className="text-[10px] text-muted-foreground mt-0.5">{t('common.done')}</span>
      </div>
    </div>
  );
}

// ─── Heatmap Cell Colors ────────────────────────────────────────────
function getHeatmapColor(level: number): string {
  switch (level) {
    case 0:
      return 'bg-muted';
    case 1:
      return 'bg-emerald-200 dark:bg-emerald-900/40';
    case 2:
      return 'bg-emerald-400 dark:bg-emerald-700/60';
    case 3:
      return 'bg-emerald-600 dark:bg-emerald-500';
    default:
      return 'bg-muted';
  }
}

// ─── Reading Heatmap ────────────────────────────────────────────────
function ReadingHeatmap({ readDatesSet }: { readDatesSet: Set<string> }) {
  const t = useT();
  const locale = useLocale();
  const heatmapData = useMemo(() => {
    const today = new Date();
    // Go back to get 84 days (12 weeks), aligned to weeks
    // Find the end of the current week (Sunday = 0 in getDay)
    const dayOfWeek = today.getDay(); // 0=Sun, 1=Mon, ...
    // We want to show weeks ending on today, with the grid going back
    // GitHub-style: rows = days of week, columns = weeks
    // We show Mon (row 1), Wed (row 3), Fri (row 5) labels

    const totalDays = 84;
    const cells: { date: string; level: number; col: number; row: number }[] = [];

    for (let i = totalDays - 1; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const dateStr = d.toISOString().split('T')[0];
      const dow = d.getDay(); // 0=Sun

      // Map to our grid: row 0=Mon(1), row 1=Tue(2), ... row 6=Sun(0)
      const row = dow === 0 ? 6 : dow - 1;
      // Column: which week from the left
      const col = Math.floor((totalDays - 1 - i) / 7);

      const level = readDatesSet.has(dateStr) ? 1 : 0;
      cells.push({ date: dateStr, level, col, row });
    }

    // Calculate month labels
    const months: { label: string; col: number }[] = [];
    let lastMonth = -1;
    for (let i = 0; i < totalDays; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - (totalDays - 1 - i));
      const month = d.getMonth();
      const col = Math.floor(i / 7);
      if (month !== lastMonth) {
        months.push({
          label: d.toLocaleDateString(locale, { month: 'short' }),
          col,
        });
        lastMonth = month;
      }
    }

    return { cells, months, totalCols: Math.ceil(totalDays / 7) };
  }, [readDatesSet, locale]);

  // Rows run Monday → Sunday; only every other label is shown to save space.
  const dayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: 'narrow' });
    // 2024-01-01 was a Monday, so rows 0..6 map cleanly onto weekday names.
    return Array.from({ length: 7 }, (_, row) =>
      row % 2 === 0 ? formatter.format(new Date(2024, 0, 1 + row, 12)) : ''
    );
  }, [locale]);

  return (
    <div className="space-y-2">
      {/* Month labels */}
      <div className="flex gap-[3px] ps-5">
        {Array.from({ length: heatmapData.totalCols }).map((_, col) => {
          const monthInfo = heatmapData.months.find(m => m.col === col);
          return (
            <div
              key={col}
              className="flex-1 min-w-0 text-[8px] text-muted-foreground/60 leading-none"
            >
              {monthInfo?.label}
            </div>
          );
        })}
      </div>

      {/* Grid */}
      <div className="flex gap-0.5">
        {/* Day labels */}
        <div className="flex flex-col gap-[3px] w-4 shrink-0 pt-0">
          {dayLabels.map((label, row) => (
            <div
              key={row}
              className="h-[10px] sm:h-[14px] flex items-center text-[8px] sm:text-[9px] text-muted-foreground/60 leading-none"
            >
              {label}
            </div>
          ))}
        </div>

        {/* Cells */}
        <div
          className="flex-1 grid grid-flow-col gap-[3px]"
          style={{
            gridTemplateRows: `repeat(7, minmax(0, 1fr))`,
            gridAutoFlow: 'column',
          }}
        >
          {/* We need to render column by column */}
          {Array.from({ length: heatmapData.totalCols }).map((_, col) => {
            const colCells = heatmapData.cells.filter(c => c.col === col);
            // Pad to always have 7 rows
            const paddedCells = Array.from({ length: 7 }).map((_, row) =>
              colCells.find(c => c.row === row) || { date: '', level: 0, col, row }
            );
            return paddedCells.map((cell, row) => (
              <div
                key={`${col}-${row}`}
                className={`w-[10px] h-[10px] sm:w-[14px] sm:h-[14px] rounded-[3px] sm:rounded-sm transition-colors ${getHeatmapColor(cell.level)}`}
                title={cell.date || ''}
              />
            ));
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center justify-end gap-1.5">
        <span className="text-[9px] text-muted-foreground/60">{t('quran.less')}</span>
        {[0, 1, 2, 3].map((level) => (
          <div
            key={level}
            className={`w-[10px] h-[10px] rounded-[2px] ${getHeatmapColor(level)}`}
          />
        ))}
        <span className="text-[9px] text-muted-foreground/60">{t('quran.more')}</span>
      </div>
    </div>
  );
}

// ─── Surah Completion Dots ──────────────────────────────────────────
function SurahCompletionDots({ surahProgress }: {
  surahProgress: Record<number, { read: number; total: number; percent: number }>;
}) {
  const dots = useMemo(() => {
    return surahs.map(s => {
      const p = surahProgress[s.number];
      if (!p) return 'none';
      if (p.percent >= 100) return 'complete';
      if (p.percent > 0) return 'partial';
      return 'none';
    });
  }, [surahProgress]);

  return (
    <div className="grid grid-cols-8 sm:grid-cols-12 md:grid-cols-16 gap-1.5 sm:gap-2">
      {dots.map((status, i) => (
        <div
          key={i}
          className={`w-2 h-2 rounded-full transition-colors ${
            status === 'complete'
              ? 'bg-emerald-500'
              : status === 'partial'
                ? 'bg-emerald-300 dark:bg-emerald-600/50'
                : 'bg-muted'
          }`}
          title={`Surah ${i + 1}: ${status === 'complete' ? 'Complete' : status === 'partial' ? 'In progress' : 'Not started'}`}
        />
      ))}
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────
export default function StatisticsView() {
  const t = useT();
  const locale = useLocale();
  const { readVerses, bookmarks, lastReadSurah, lastReadAyah, setCurrentSurah, setCurrentView, setSidebarOpen, getReadingStreak, getTotalReadingDays, markTodayRead, readDates } = useQuranStore();

  const stats = useMemo(() => {
    const totalVerses = 6236;
    const readCount = readVerses.length;
    const readPercent = Math.round((readCount / totalVerses) * 100);

    // Per-surah progress
    const surahProgress: Record<number, { read: number; total: number; percent: number }> = {};
    for (const surah of surahs) {
      const read = readVerses.filter(v => parseInt(v.split(':')[0]) === surah.number).length;
      surahProgress[surah.number] = {
        read,
        total: surah.numberOfAyahs,
        percent: surah.numberOfAyahs > 0 ? Math.round((read / surah.numberOfAyahs) * 100) : 0,
      };
    }

    // Per-juz progress
    const juzProgress = juzData.slice(0, 29).map(juz => {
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
      return { juz: juz.number, read: juzRead, total: juzTotal, percent: juzTotal > 0 ? Math.round((juzRead / juzTotal) * 100) : 0 };
    });

    // Completed surahs
    const completedSurahs = Object.values(surahProgress).filter(s => s.percent >= 100).length;

    // Most read surah
    let mostReadSurah = 0;
    let mostReadCount = 0;
    for (const [numStr, data] of Object.entries(surahProgress)) {
      if (data.read > mostReadCount) {
        mostReadCount = data.read;
        mostReadSurah = parseInt(numStr);
      }
    }

    return {
      totalVerses, readCount, readPercent, surahProgress,
      juzProgress, completedSurahs, mostReadSurah, mostReadCount,
    };
  }, [readVerses]);

  const lastReadInfo = lastReadSurah ? getSurahByNumber(lastReadSurah) : null;
  const streak = getReadingStreak();
  const totalDays = getTotalReadingDays();
  const memorization = useMemo(
    () => summarizeMemorization(loadMemorizationProgress()),
    []
  );
  const longestStreak = useMemo(() => {
    if (readVerses.length === 0) return 0;
    return streak;
  }, [readVerses, streak]);

  // Set of read dates for heatmap
  const readDatesSet = useMemo(() => new Set(readDates), [readDates]);

  const handleContinueReading = () => {
    if (lastReadSurah) {
      setCurrentSurah(lastReadSurah);
      setCurrentView('reader');
      setSidebarOpen(false);
    }
  };

  // Week day data for improved streak bars
  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const checkDate = new Date();
      checkDate.setDate(checkDate.getDate() - (6 - i));
      const dateStr = checkDate.toISOString().split('T')[0];
      const dayName = checkDate.toLocaleDateString(locale, { weekday: 'short' });
      const isActive = readDates.includes(dateStr);
      const isToday = i === 6;
      return { dateStr, dayName, isActive, isToday };
    });
  }, [readDates, locale]);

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
        <div className="max-w-3xl lg:max-w-6xl mx-auto relative z-10">
          <div className="flex items-center gap-3 mb-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold">{t('quran.statistics')}</h1>
              <p className="text-cyan-100/80 text-sm sm:text-base">{t('quran.statisticsSubtitle')}</p>
            </div>
            <span className="text-2xl sm:text-3xl font-bold font-arabic text-white/30 ml-auto" dir="rtl">الإحصائيات</span>
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="max-w-3xl lg:max-w-6xl mx-auto space-y-4">
          {/* Circular Progress Ring */}
          <Card className="border-border/50">
            <div className="p-6 flex flex-col items-center">
              <CircularProgressRing percent={stats.readPercent} />
              <p className="text-sm text-muted-foreground mt-3 text-center">
                {stats.readCount.toLocaleString()} / {stats.totalVerses.toLocaleString()} {t('quran.versesRead')}
              </p>
            </div>
          </Card>

          {/* Main Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Card className="p-4 border-border/50">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                  <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">{t('quran.totalRead')}</span>
              </div>
              <p className="text-2xl font-bold">{stats.completedSurahs}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.surahsFullyRead')}</p>
              <div className="flex gap-0.5 mt-3">
                {Array.from({ length: 30 }).map((_, i) => {
                  const filled = Math.round((i / 30) * 114) < stats.completedSurahs;
                  return (
                    <div
                      key={i}
                      className="flex-1 h-2 rounded-full transition-all"
                      style={{ backgroundColor: filled ? '#059669' : 'var(--muted)' }}
                    />
                  );
                })}
              </div>
            </Card>

            <Card className="p-4 border-border/50">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center">
                  <Target className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">{t('quran.bookmarks')}</span>
              </div>
              <p className="text-2xl font-bold">{bookmarks.length}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.savedVerses')}</p>
            </Card>

            <Card className="p-4 border-border/50">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                  <Star className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">{t('quran.surah')}</span>
              </div>
              {stats.mostReadSurah > 0 ? (
                <>
                  <p className="text-sm font-bold truncate">{getSurahByNumber(stats.mostReadSurah)?.englishName}</p>
                  <p className="text-[11px] font-arabic text-muted-foreground mt-0.5" dir="rtl">
                    {getSurahByNumber(stats.mostReadSurah)?.name}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-1">{stats.mostReadCount} {t('quran.versesRead')}</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">{t('quran.startReadingNow')}</p>
              )}
            </Card>

            <Card className="p-4 border-border/50">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center">
                  <Calendar className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">{t('quran.totalDaysLabel')}</span>
              </div>
              <p className="text-2xl font-bold">{totalDays}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{t('common.days')}</p>
              <Progress value={Math.min((totalDays / 365) * 100, 100)} className="h-2 mt-3 bg-muted" />
            </Card>
          </div>

          {/* Memorization */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <Brain className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">
                  {t('quran.memorization')}
                </span>
              </div>
              <Badge variant="secondary" className="text-[10px]">
                {memorization.totalAyahs} {t('quran.ayah')}
              </Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div>
                <p className="text-2xl font-bold">{memorization.surahsTouched}</p>
                <p className="text-[10px] text-muted-foreground">{t('quran.surahsPracticed')}</p>
              </div>
              <div>
                <p className="text-2xl font-bold">{memorization.completedSurahs}</p>
                <p className="text-[10px] text-muted-foreground">{t('quran.surahsComplete')}</p>
              </div>
            </div>
            <Progress
              value={Math.min((memorization.totalAyahs / 6236) * 100, 100)}
              className="h-2 bg-muted"
            />
            <div className="flex items-center justify-between mt-2 gap-2">
              <p className="text-[10px] text-muted-foreground">
                {t('quran.memorizedAyahs', { done: memorization.totalAyahs, total: 6236 })}
              </p>
              {memorization.totalAyahs === 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[10px] text-emerald-700 dark:text-emerald-400"
                  onClick={() => {
                    setCurrentView('memorization');
                    setSidebarOpen(false);
                  }}
                >
                  {t('quran.practiceMemorization')}
                </Button>
              )}
            </div>
          </Card>

          {/* Reading Streak Card (Improved) */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center">
                  <Flame className="h-4 w-4 text-orange-500 dark:text-orange-400" />
                </div>
                <span className="text-[11px] text-muted-foreground font-medium">{t('home.prayerStreak')}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-[10px] text-muted-foreground">
                  {t('quran.totalDaysCount', { count: totalDays })}
                </span>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <Flame className={`h-7 w-7 mb-1 ${streak > 0 ? 'text-orange-500 dark:text-orange-400' : 'text-muted-foreground/40'}`} />
              <span className="text-4xl font-bold text-orange-500 dark:text-orange-400">{streak}</span>
              <span className="text-sm text-muted-foreground mb-1.5">
                {t('quran.streakDays', { count: streak })}
              </span>
              {streak >= 7 && (
                <span className="ml-auto text-[10px] bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400 px-2 py-0.5 rounded-full font-medium">{t('quran.onFire')}</span>
              )}
              {streak >= 30 && (
                <span className="ml-1 text-[10px] bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full font-medium">{t('quran.amazing')}</span>
              )}
            </div>
            {/* Improved Week visualization - taller bars with rounded caps */}
            <div className="flex gap-1.5 mt-4">
              {weekDays.map((day, i) => (
                <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
                  <div
                    className={`w-full h-8 rounded-lg transition-all duration-300 ${
                      day.isActive
                        ? 'bg-gradient-to-t from-emerald-600 to-emerald-400 dark:from-emerald-500 dark:to-emerald-300 shadow-sm shadow-emerald-500/25'
                        : day.isToday
                          ? 'bg-muted border border-dashed border-emerald-300 dark:border-emerald-700'
                          : 'bg-muted/50'
                    }`}
                    style={{
                      animation: day.isActive ? 'streakPulse 2s ease-in-out infinite' : 'none',
                    }}
                  />
                  <span className={`text-[9px] ${day.isToday ? 'font-bold text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground/60'}`}>
                    {day.dayName.slice(0, 2)}
                  </span>
                </div>
              ))}
            </div>
            <style jsx>{`
              @keyframes streakPulse {
                0%, 100% { opacity: 1; transform: scaleY(1); }
                50% { opacity: 0.85; transform: scaleY(0.95); }
              }
            `}</style>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Reading Activity Heatmap */}
          <Card className="border-border/50">
            <div className="p-4 pb-2">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                  <BookOpen className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.readingProgress')}</span>
              </div>
            </div>
            <div className="px-4 pb-4 overflow-x-auto">
              <div className="min-w-[280px] sm:min-w-0">
                <ReadingHeatmap readDatesSet={readDatesSet} />
              </div>
            </div>
          </Card>

          {lastReadInfo && (
            <Card className="border-border/50">
              <div className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.lastRead')}</span>
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm">{lastReadInfo.englishName}</p>
                    <p className="text-xs text-muted-foreground">{lastReadInfo.name} · {t('quran.ayah')} {lastReadAyah || 1}</p>
                  </div>
                  <Button
                    size="sm"
                    className="bg-emerald-600 hover:bg-emerald-700 text-white h-8"
                    onClick={handleContinueReading}
                  >
                    {t('quran.continueLabel')}
                  </Button>
                </div>
              </div>
            </Card>
          )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Juz Progress */}
          <Card className="border-border/50">
            <div className="p-4 pb-2">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.juz')} {t('quran.readingProgress')}</span>
              </div>
            </div>
            <div className="px-4 pb-4 space-y-2.5">
              {stats.juzProgress.map((juz) => (
                <div key={juz.juz} className="flex items-center gap-3">
                  <span className="text-[11px] font-bold text-muted-foreground w-6 text-right">{juz.juz}</span>
                  <div className="flex-1">
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          juz.percent >= 100
                            ? 'bg-emerald-500'
                            : juz.percent > 0
                              ? 'bg-emerald-400/70'
                              : 'bg-transparent'
                        }`}
                        style={{ width: `${juz.percent}%` }}
                      />
                    </div>
                  </div>
                  <span className={`text-[10px] font-medium w-8 text-right ${
                    juz.percent >= 100 ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'
                  }`}>
                    {juz.percent >= 100 ? '✓' : `${juz.percent}%`}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          {/* Surah Completion Overview */}
          <Card className="border-border/50">
            <div className="p-4 pb-2">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.surah')} {t('quran.readingProgress')}</span>
                </div>
                <Badge variant="secondary" className="text-[10px] h-5">
                  {stats.completedSurahs}/114
                </Badge>
              </div>
              <p className="text-[10px] text-muted-foreground/70 mb-3">{t('quran.surahTotal')}</p>
            </div>
            <div className="px-4 pb-4">
              <SurahCompletionDots surahProgress={stats.surahProgress} />
              <div className="flex items-center gap-3 mt-3">
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-[9px] text-muted-foreground">{t('quran.complete')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-300 dark:bg-emerald-600/50" />
                  <span className="text-[9px] text-muted-foreground">{t('quran.inProgress')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-muted" />
                  <span className="text-[9px] text-muted-foreground">{t('quran.notStarted')}</span>
                </div>
              </div>
            </div>
          </Card>
          </div>

          {/* Quick Start - Surahs not yet started */}
          {stats.completedSurahs < 114 && (
            <Card className="border-border/50">
              <div className="p-4 pb-3">
                <div className="flex items-center gap-2 mb-1">
                  <BookOpen className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.suggestedNext')}</span>
                </div>
              </div>
              <div className="px-4 pb-4 space-y-1.5">
                {surahs
                  .filter(s => {
                    const p = stats.surahProgress[s.number];
                    return p && p.percent === 0;
                  })
                  .slice(0, 5)
                  .map((surah) => (
                    <button
                      key={surah.number}
                      className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-muted/50 transition-colors text-left"
                      onClick={() => {
                        setCurrentSurah(surah.number);
                        setCurrentView('reader');
                        setSidebarOpen(false);
                      }}
                    >
                      <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center text-xs font-bold text-emerald-600">
                        {surah.number}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{surah.englishName}</p>
                        <p className="text-[10px] text-muted-foreground">{surah.englishNameTranslation} · {surah.numberOfAyahs} {t('quran.verses')}</p>
                      </div>
                      <span className="text-lg font-arabic text-muted-foreground">{surah.name}</span>
                    </button>
                  ))}
              </div>
            </Card>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}