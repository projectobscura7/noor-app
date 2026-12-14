'use client';

import { useState, useMemo, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, BookOpen, ArrowRight, Clock, Sparkles, Info, Hash, Star, TrendingUp, ChevronRight, Settings, Download } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardButton } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useQuranStore } from '@/stores/useQuranStore';
import { surahs, getSurahByNumber, toArabicNumerals, COLLECTION_COLORS } from '@/data/surahs';
import { getSurahRukus, getSurahWords } from '@/data/surah-info';
import SurahInfoPanel from '@/components/quran/SurahInfoPanel';
import { getTodayOccasion } from '@/lib/verse-of-the-day';
import { useVerseOfTheDay } from '@/hooks/use-verse-of-the-day';
import { prefetchSurahData, resolveTranslationIds } from '@/hooks/use-surah-data';
import { useT, useLocale } from '@/lib/i18n';
import { searchSurahs } from '@/lib/quran-search';

const FILTER_TAB_DATA = [
  { value: 'all' as const, key: 'all' as const, count: surahs.length, icon: '📜' },
  { value: 'Meccan' as const, key: 'meccan' as const, count: surahs.filter(s => s.revelationType === 'Meccan').length, icon: '🕋' },
  { value: 'Medinan' as const, key: 'medinan' as const, count: surahs.filter(s => s.revelationType === 'Medinan').length, icon: '🕌' },
];

export default function SurahList() {
  const t = useT();
  const locale = useLocale();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'Meccan' | 'Medinan'>('all');
  const [infoSurah, setInfoSurah] = useState<number | null>(null);
  const { setCurrentSurah, setCurrentView, lastReadSurah, lastReadAyah, setSidebarOpen, readVerses, settings } = useQuranStore();
  const queryClient = useQueryClient();
  const translationIds = useMemo(
    () => resolveTranslationIds(settings.selectedTranslations),
    [settings.selectedTranslations]
  );

  const filterTabs = useMemo(() => FILTER_TAB_DATA.map(tab => ({
    ...tab,
    label: t(`quran.${tab.key}`),
  })), [t]);

  const lastReadSurahInfo = lastReadSurah ? getSurahByNumber(lastReadSurah) : null;
  // Localized verse of the day — text synced to the app language
  const { verse: dailyVerse } = useVerseOfTheDay(locale);
  const todayOccasion = getTodayOccasion();

  const filtered = useMemo(() => {
    if (search.trim()) {
      return searchSurahs(search).filter(s => filter === 'all' || s.revelationType === filter);
    }
    return filter === 'all' ? surahs : surahs.filter(s => s.revelationType === filter);
  }, [search, filter]);

  const handleSurahClick = useCallback((num: number) => {
    prefetchSurahData(queryClient, num, translationIds);
    setCurrentSurah(num);
    setCurrentView('reader');
    setSidebarOpen(false);
  }, [queryClient, translationIds, setCurrentSurah, setCurrentView, setSidebarOpen]);

  // Calculate reading progress
  const totalAyahs = 6236;
  const readCount = readVerses.length;
  const readPercent = Math.round((readCount / totalAyahs) * 100);
  const surahsStarted = new Set(readVerses.map(v => parseInt(v.split(':')[0]))).size;

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ═══════════ SINGLE SCROLLABLE CONTAINER ═══════════ */}
      <div className="flex-1 min-h-0 overflow-y-auto">

        {/* ═══════════ HERO SECTION ═══════════ */}
        <div className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-5 lg:pt-6 pb-7 text-white relative overflow-hidden">
          {/* Geometric pattern */}
          <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
          }} />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none z-[1]" />
          {/* Decorative crescent */}
          <svg className="absolute top-3 right-5 w-28 h-28 z-[2] hidden lg:block opacity-15" viewBox="0 0 120 120" fill="none">
            <path d="M85 60A35 35 0 1 1 50 25a28 28 0 0 0 35 35z" fill="white" />
            <polygon points="100,20 103,28 111,28 105,33 107,41 100,36 93,41 95,33 89,28 97,28" fill="white" />
          </svg>

          <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
            {/* Title row */}
            <div className="flex items-center justify-between mb-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold font-arabic shimmer-text">القرآن الكريم</h1>
                <p className="text-cyan-100/80 text-sm sm:text-base font-light tracking-wide mt-0.5">{t('quran.theNobleQuran')}</p>
              </div>
              <div className="flex items-center gap-2">
                {todayOccasion && (
                  <div className="hidden sm:flex items-center gap-1.5 bg-white/[0.1] border border-white/[0.12] rounded-full px-3 py-1.5 backdrop-blur-sm">
                    <span className="text-sm">{todayOccasion.emoji}</span>
                    <span className="text-[11px] text-cyan-200/70 font-medium">{todayOccasion.name}</span>
                  </div>
                )}
                <button
                  onClick={() => setCurrentView('download-center')}
                  className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/[0.1] flex items-center justify-center text-emerald-300/70 hover:text-emerald-200 hover:bg-emerald-500/20 transition-all"
                  aria-label={t('quran.downloadCenter')}
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setCurrentView('settings')}
                  className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/[0.1] flex items-center justify-center text-cyan-200/70 hover:text-white hover:bg-white/[0.15] transition-all"
                  aria-label={t('quran.quranSettings')}
                >
                  <Settings className="h-4 w-4" />
                </button>
                <div className="text-right hidden sm:block">
                  <p className="text-xl font-bold font-arabic bismillah-glow" dir="rtl">بِسْمِ ٱللَّهِ</p>
                  <p className="text-cyan-200/50 text-[10px] mt-0.5">{t('quran.inTheNameOfAllah')}</p>
                </div>
              </div>
            </div>

            {/* Stats pills */}
            <div className="flex items-center gap-2 mb-4 overflow-x-auto scrollbar-hide">
              {[
                { val: '114', label: t('quran.surahs') },
                { val: '6,236', label: t('quran.verses') },
                { val: '30', label: t('quran.juz') },
                { val: `${readPercent}%`, label: t('quran.read') },
              ].map((s) => (
                <div key={s.label} className="flex-shrink-0 flex items-center gap-1.5 bg-white/[0.08] border border-white/[0.06] rounded-full px-3 py-1.5 backdrop-blur-sm">
                  <span className="text-sm font-bold tabular-nums">{s.val}</span>
                  <span className="text-[10px] text-cyan-200/60">{s.label}</span>
                </div>
              ))}
            </div>

            {/* Search bar */}
            <div className="relative">
              <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-300/70" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('quran.surahSearchPlaceholder')}
                className="ps-10 pe-10 bg-white/[0.12] border-white/[0.15] text-white placeholder:text-cyan-200/50 focus:bg-white/[0.18] focus:border-white/30 rounded-2xl h-11 text-sm"
              />
              {search && (
                <button
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-cyan-200/60 hover:text-white transition-colors text-xs"
                  onClick={() => setSearch('')}
                >
                  {t('quran.clear')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* ═══════════ CONTENT AREA ═══════════ */}
        <div className="px-4 py-4 space-y-4">
          <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-4">

            {/* ═══════════ VERSE OF THE DAY ═══════════ */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05, duration: 0.4 }}
            >
              <CardButton
                className="cursor-pointer border-0 shadow-lg overflow-hidden group"
                onClick={() => handleSurahClick(dailyVerse.surah)}
              >
                {/* Gradient background */}
                <div className="relative bg-gradient-to-br from-emerald-50 via-teal-50 to-cyan-50 dark:from-[#0a1f1a] dark:via-[#0d2926] dark:to-[#0f2530]">
                  {/* Subtle decorative circles */}
                  <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-emerald-400/10 dark:bg-emerald-500/5 pointer-events-none" />
                  <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-teal-400/10 dark:bg-teal-500/5 pointer-events-none" />

                  {/* Start accent bar */}
                  <div className="absolute start-0 top-0 bottom-0 w-1 bg-gradient-to-b from-emerald-500 via-teal-500 to-cyan-500" />

                  <div className="relative p-4 sm:p-5 ps-5 sm:ps-6">
                    {/* Header */}
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-md shadow-emerald-500/20">
                        <Sparkles className="h-4 w-4 text-white" />
                      </div>
                      <div className="flex items-center gap-2">
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-widest">
                          {dailyVerse.occasion ? `${dailyVerse.occasionEmoji} ${dailyVerse.occasion}` : t('quran.verseOfTheDay')}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-emerald-400/50 ml-auto group-hover:translate-x-0.5 transition-transform" />
                    </div>

                    {/* Arabic text */}
                    <p className="text-lg sm:text-xl font-arabic text-emerald-900/80 dark:text-emerald-100/80 leading-relaxed mb-2" dir="rtl">
                      {dailyVerse.arabic}
                    </p>

                    {/* English translation */}
                    <p className="text-sm text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-2">
                      &ldquo;{dailyVerse.text}&rdquo;
                    </p>

                    {/* Source reference */}
                    <div className="flex items-center gap-2 mt-3">
                      <div className="h-px flex-1 bg-gradient-to-r from-emerald-300/30 to-transparent dark:from-emerald-700/30" />
                      <p className="text-[11px] font-semibold text-emerald-600/80 dark:text-emerald-400/80">{dailyVerse.name}</p>
                      <div className="h-px flex-1 bg-gradient-to-l from-emerald-300/30 to-transparent dark:from-emerald-700/30" />
                    </div>
                  </div>
                </div>
              </CardButton>
            </motion.div>

            {/* ═══════════ QUICK ACTION ROW (Continue Reading + Stats) ═══════════ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Continue Reading */}
              {lastReadSurahInfo && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1, duration: 0.4 }}
                >
                  <CardButton
                    className="cursor-pointer border-border/40 hover:border-amber-300/50 dark:hover:border-amber-700/50 hover:shadow-md transition-all duration-300 overflow-hidden group h-full"
                    onClick={() => handleSurahClick(lastReadSurah!)}
                  >
                    <div className="relative p-4">
                      {/* Subtle bg glow on hover */}
                      <div className="absolute inset-0 bg-gradient-to-br from-amber-50/0 to-orange-50/0 group-hover:from-amber-50/60 group-hover:to-orange-50/30 dark:group-hover:from-amber-950/20 dark:group-hover:to-orange-950/10 transition-colors duration-300" />

                      <div className="relative flex items-center gap-3">
                        <div className="flex-shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md shadow-amber-400/20">
                          <BookOpen className="h-5 w-5 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {t('quran.continueReading')}
                          </p>
                          <p className="font-bold text-sm text-foreground truncate mt-0.5">
                            {lastReadSurahInfo.englishName}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
                            <span className="font-arabic text-sm">{lastReadSurahInfo.name}</span>
                            <span className="text-border">·</span>
                            {t('quran.ayah')} {lastReadAyah || 1}
                          </p>
                        </div>
                        <ArrowRight className="h-5 w-5 text-muted-foreground/40 group-hover:text-amber-500 group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </CardButton>
                </motion.div>
              )}

              {/* Reading Progress */}
              {readCount > 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15, duration: 0.4 }}
                >
                  <Card className="border-border/40 h-full overflow-hidden">
                    <div className="relative p-4 h-full flex flex-col justify-center">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="flex-shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center shadow-md shadow-emerald-400/20">
                          <TrendingUp className="h-5 w-5 text-white" />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">{t('quran.yourProgress')}</p>
                          <p className="text-2xl font-bold tabular-nums text-foreground mt-0.5">{readPercent}%</p>
                        </div>
                      </div>
                      <Progress value={readPercent} className="h-2 bg-muted rounded-full" />
                      <div className="flex items-center justify-between mt-2">
                        <p className="text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">{readCount.toLocaleString()}</span> / {totalAyahs.toLocaleString()} {t('quran.verses')}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          <span className="font-semibold text-foreground">{surahsStarted}</span> / 114 {t('quran.surahs')}
                        </p>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )}

              {/* Placeholder card when no last read and no progress */}
              {!lastReadSurahInfo && readCount === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1, duration: 0.4 }}
                >
                  <CardButton
                    className="cursor-pointer border-border/40 hover:border-emerald-300/50 dark:hover:border-emerald-700/50 hover:shadow-md transition-all duration-300 overflow-hidden group h-full"
                    onClick={() => handleSurahClick(1)}
                  >
                    <div className="relative p-4 h-full flex flex-col justify-center">
                      <div className="flex items-center gap-3">
                        <div className="flex-shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center shadow-md shadow-emerald-400/20">
                          <Star className="h-5 w-5 text-white" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">{t('quran.startReading')}</p>
                          <p className="font-bold text-sm text-foreground mt-0.5">{t('quran.beginWithAlFatihah')}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{t('quran.theOpening7Verses')}</p>
                        </div>
                        <ArrowRight className="h-5 w-5 text-muted-foreground/40 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </CardButton>
                </motion.div>
              )}
            </div>

            {/* ═══════════ FILTER TABS ═══════════ */}
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.3 }}
              className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl -mx-4 px-4 pt-2 pb-2"
            >
              <div className="flex items-center gap-2 p-1 bg-muted/40 rounded-2xl border border-border/30">
                {filterTabs.map((tab) => {
                  const isActive = filter === tab.value;
                  return (
                    <button
                      key={tab.value}
                      onClick={() => setFilter(tab.value)}
                      className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                        isActive
                          ? 'bg-background text-foreground shadow-sm border border-border/50'
                          : 'text-muted-foreground hover:text-foreground/70 hover:bg-muted/60'
                      }`}
                    >
                      <span className="text-xs">{tab.icon}</span>
                      <span className="text-xs sm:text-sm">{tab.label}</span>
                      <span className={`text-[10px] tabular-nums px-1.5 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-400 font-bold'
                          : 'bg-muted text-muted-foreground'
                      }`}>
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* ═══════════ SURAHS GRID ═══════════ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 pb-6">
              <AnimatePresence mode="popLayout">
                {filtered.map((surah, index) => {
                  const surahReadCount = readVerses.filter(v => parseInt(v.split(':')[0]) === surah.number).length;
                  const surahProgress = surah.numberOfAyahs > 0 ? (surahReadCount / surah.numberOfAyahs) * 100 : 0;
                  const isMeccan = surah.revelationType === 'Meccan';

                  return (
                    <motion.div
                      key={surah.number}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ delay: Math.min(index * 0.012, 0.3), duration: 0.2 }}
                      layout
                    >
                      <Card className="group hover:shadow-md hover:border-emerald-200/60 dark:hover:border-emerald-800/50 transition-all duration-200 border-border/30 overflow-hidden">
                        <div className="flex items-center gap-3 p-3 sm:p-3.5">
                          <button
                            type="button"
                            onClick={() => handleSurahClick(surah.number)}
                            className="flex flex-1 min-w-0 items-center gap-3 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-inset"
                          >
                          {/* Surah Number Hexagon */}
                          <div className="flex-shrink-0 relative w-11 h-11">
                            <svg viewBox="0 0 48 48" className="w-full h-full">
                              <path
                                d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                className={isMeccan
                                  ? 'text-amber-500/70 dark:text-amber-400/50'
                                  : 'text-teal-500/70 dark:text-teal-400/50'
                                }
                              />
                              {surahProgress > 0 && (
                                <path
                                  d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
                                  fill="currentColor"
                                  fillOpacity="0.06"
                                  className="text-emerald-600"
                                />
                              )}
                            </svg>
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-foreground/80">
                              {surah.number}
                            </span>
                          </div>

                          {/* Surah Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold text-sm text-foreground truncate">{surah.englishName}</h3>
                            </div>
                            <div className="flex items-center gap-1.5 mt-1">
                              <Badge
                                variant="secondary"
                                className={`text-[9px] px-1.5 py-0 h-4 font-medium ${
                                  isMeccan
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                    : 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400'
                                }`}
                              >
                                {isMeccan ? 'مكية' : 'مدنية'}
                              </Badge>
                              <span className="text-[11px] text-muted-foreground">{surah.numberOfAyahs} {t('quran.verses')}</span>
                              {surahProgress > 0 && surahProgress < 100 && (
                                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold ml-auto">
                                  {Math.round(surahProgress)}%
                                </span>
                              )}
                              {surahProgress >= 100 && (
                                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5 ml-auto">
                                  <BookOpen className="h-2.5 w-2.5" /> {t('quran.done')}
                                </span>
                              )}
                            </div>
                            {surahProgress > 0 && (
                              <div className="mt-1.5 h-0.5 bg-muted rounded-full overflow-hidden max-w-[120px]">
                                <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all" style={{ width: `${surahProgress}%` }} />
                              </div>
                            )}
                          </div>

                          {/* Arabic Name + Meta */}
                          <div className="flex-shrink-0 flex flex-col items-end gap-1">
                            <p className="text-xl sm:text-2xl leading-tight font-arabic text-foreground/70">{surah.name}</p>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/50">
                              <span className="flex items-center gap-0.5">
                                <Hash className="h-2.5 w-2.5" />
                                {getSurahRukus(surah.number)}
                              </span>
                              <span>·</span>
                              <span>{getSurahWords(surah.number).toLocaleString()} {t('quran.words')}</span>
                            </div>
                          </div>
                          </button>

                          {/* Info button */}
                          <button
                            type="button"
                            className="flex-shrink-0 w-7 h-7 rounded-lg bg-muted/40 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity hover:bg-emerald-50 dark:hover:bg-emerald-900/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                            onClick={() => setInfoSurah(surah.number)}
                            aria-label={t('quran.surahInfo')}
                          >
                            <Info className="h-3.5 w-3.5 text-muted-foreground" />
                          </button>
                        </div>
                      </Card>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Empty state */}
              {filtered.length === 0 && (
                <div className="text-center py-16 text-muted-foreground col-span-full">
                  <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                    <Search className="h-7 w-7 opacity-30" />
                  </div>
                  <p className="text-sm font-medium">{t('quran.noSurahsFound')}</p>
                  <p className="text-xs mt-1 text-muted-foreground/60">{t('quran.trySearchingArabicOrEnglish')}</p>
                  <button
                    className="mt-3 text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline"
                    onClick={() => { setSearch(''); setFilter('all'); }}
                  >
                    {t('quran.clearFilters')}
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </div>

      {/* Surah Info Panel */}
      {infoSurah && (
        <SurahInfoPanel
          surahNumber={infoSurah}
          open={!!infoSurah}
          onOpenChange={(open) => { if (!open) setInfoSurah(null); }}
        />
      )}
    </div>
  );
}