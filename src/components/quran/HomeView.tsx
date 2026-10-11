'use client';

import { useMemo } from 'react';
import { motion, type Variants } from 'framer-motion';
import {
  BookOpen, ArrowRight, Sparkles, Flame, Target,
  ChevronRight, Search, Bookmark, BarChart3, Library,
  Clock, Heart, Star, BookText, Languages, GraduationCap,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useQuranStore } from '@/stores/useQuranStore';
import { surahs, getSurahByNumber } from '@/data/surahs';
import type { ViewType } from '@/lib/quran-types';

// Curated daily verses
const dailyVerses = [
  { surah: 2, ayah: 255, text: "Allah! There is no deity except Him, the Ever-Living, the Sustainer of existence.", name: "Ayatul Kursi", ref: "Al-Baqarah 2:255", arabic: "آيَةُ الكُرْسِيّ" },
  { surah: 36, ayah: 1, text: "Ya Sin. By the wise Quran.", name: "Ya Sin", ref: "Surah Ya Sin 36:1", arabic: "يسٓ" },
  { surah: 67, ayah: 1, text: "Blessed is He in whose hand is dominion, and He is over all things competent.", name: "Al-Mulk", ref: "Surah Al-Mulk 67:1", arabic: "تَبَارَكَ الَّذِي بِيَدِهِ الْمُلْكُ" },
  { surah: 112, ayah: 1, text: "Say, 'He is Allah, the One.'", name: "Al-Ikhlas", ref: "Surah Al-Ikhlas 112:1", arabic: "قُلْ هُوَ اللَّهُ أَحَدٌ" },
  { surah: 55, ayah: 13, text: "So which of the favors of your Lord would you deny?", name: "Ar-Rahman", ref: "Surah Ar-Rahman 55:13", arabic: "فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ" },
  { surah: 94, ayah: 6, text: "Indeed, with hardship comes ease.", name: "Ash-Sharh", ref: "Surah Ash-Sharh 94:6", arabic: "إِنَّ مَعَ الْعُسْرِ يُسْرًا" },
  { surah: 2, ayah: 286, text: "Allah does not burden a soul beyond that it can bear.", name: "Al-Baqarah", ref: "Surah Al-Baqarah 2:286", arabic: "لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا" },
];

function getDailyVerse() {
  const dayOfYear = Math.floor((Date.now() - new Date(new Date().getFullYear(), 0, 0).getTime()) / 86400000);
  return dailyVerses[dayOfYear % dailyVerses.length];
}

const stagger: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as const } },
};

const quickActions: { id: ViewType; label: string; icon: typeof BookOpen; gradient: string }[] = [
  { id: 'surah-list', label: 'Browse Surahs', icon: Library, gradient: 'from-emerald-500 to-emerald-700' },
  { id: 'search', label: 'Search Quran', icon: Search, gradient: 'from-teal-500 to-cyan-700' },
  { id: 'bookmarks', label: 'Bookmarks', icon: Bookmark, gradient: 'from-amber-500 to-orange-600' },
  { id: 'statistics', label: 'Statistics', icon: BarChart3, gradient: 'from-violet-500 to-purple-700' },
  { id: 'tafsir-library', label: 'Tafsir Library', icon: BookText, gradient: 'from-rose-500 to-pink-700' },
  { id: 'translations-library', label: 'Translations', icon: Languages, gradient: 'from-sky-500 to-blue-700' },
];

export default function HomeView() {
  const {
    setCurrentSurah, setCurrentView, lastReadSurah, lastReadAyah,
    setSidebarOpen, readVerses, setCurrentSurahData, setTranslationData,
    getDailyGoalProgress, getReadingStreak, getTotalReadingDays,
    bookmarks,
  } = useQuranStore();

  const lastReadSurahInfo = lastReadSurah ? getSurahByNumber(lastReadSurah) : null;
  const dailyVerse = getDailyVerse();

  const handleSurahClick = (num: number) => {
    setCurrentSurah(num);
    setCurrentSurahData(null);
    setTranslationData(null);
    setCurrentView('reader');
    setSidebarOpen(false);
  };

  const handleNav = (view: ViewType) => {
    setCurrentView(view);
    setSidebarOpen(false);
  };

  // Calculate reading progress
  const totalAyahs = 6236;
  const readCount = readVerses.length;
  const readPercent = Math.round((readCount / totalAyahs) * 100);
  const surahsStarted = new Set(readVerses.map(v => parseInt(v.split(':')[0]))).size;

  // Daily goal & streak
  const dailyGoal = getDailyGoalProgress();
  const streak = getReadingStreak();
  const totalDays = getTotalReadingDays();

  // Recent surahs (from readVerses, deduplicated, last 6)
  const recentSurahs = useMemo(() => {
    const seen = new Set<number>();
    const result: number[] = [];
    // readVerses are stored as "surah:ayah", most recent at end
    for (let i = readVerses.length - 1; i >= 0; i--) {
      const sNum = parseInt(readVerses[i].split(':')[0]);
      if (!seen.has(sNum)) {
        seen.add(sNum);
        result.push(sNum);
        if (result.length >= 6) break;
      }
    }
    return result.map(n => getSurahByNumber(n)).filter((s): s is typeof s & NonNullable<typeof s> => Boolean(s));
  }, [readVerses]);

  const [greeting, dateStr] = useMemo(() => {
    const today = new Date();
    return [
      today.getHours() < 12 ? 'Good Morning' : today.getHours() < 17 ? 'Good Afternoon' : 'Good Evening',
      today.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }),
    ];
  }, []);

  return (
    <div className="flex flex-col h-full">
      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto reader-scroll">
        <div className="px-4 sm:px-6 pb-8">
          <div className="max-w-4xl lg:max-w-5xl mx-auto">

            {/* ── Header ── */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="pt-6 pb-5"
            >
              <p className="text-sm text-muted-foreground font-medium" suppressHydrationWarning>{greeting}</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground mt-0.5 tracking-tight">Home</h1>
              <p className="text-xs text-muted-foreground/70 mt-1" suppressHydrationWarning>{dateStr}</p>
            </motion.div>

            {/* ── Verse of the Day ── */}
            <motion.div
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="mb-4"
            >
              <Card
                className="cursor-pointer border-0 shadow-lg overflow-hidden relative group hover:shadow-xl transition-all duration-300"
                onClick={() => handleSurahClick(dailyVerse.surah)}
              >
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 dark:from-emerald-800 dark:via-emerald-900 dark:to-teal-950" />
                {/* Decorative pattern */}
                <div className="absolute inset-0 opacity-[0.06]" style={{
                  backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                }} />
                {/* Decorative arch */}
                <div className="absolute top-3 right-3 sm:top-4 sm:right-4 opacity-10">
                  <svg width="80" height="80" viewBox="0 0 100 100" fill="none">
                    <path d="M50 5 C20 5, 5 30, 5 55 L5 95 L95 95 L95 55 C95 30, 80 5, 50 5Z" stroke="white" strokeWidth="2" fill="none" />
                    <circle cx="50" cy="35" r="15" stroke="white" strokeWidth="1.5" fill="none" />
                  </svg>
                </div>

                <div className="relative z-10 p-5 sm:p-7">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                      <Sparkles className="h-4 w-4 text-white" />
                    </div>
                    <p className="text-xs font-semibold text-emerald-100 uppercase tracking-wider">Verse of the Day</p>
                  </div>
                  <p className="text-xl sm:text-2xl lg:text-3xl font-arabic text-white/90 leading-relaxed mb-3" dir="rtl">
                    {dailyVerse.arabic}
                  </p>
                  <p className="text-sm sm:text-base text-white/75 leading-relaxed italic">
                    &ldquo;{dailyVerse.text}&rdquo;
                  </p>
                  <div className="mt-4 flex items-center justify-between">
                    <p className="text-xs text-emerald-200/70 font-medium">{dailyVerse.ref}</p>
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-white group-hover:text-emerald-200 transition-colors">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Read Surah</span>
                      <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>

            {/* ── Two-Column Cards: Continue Reading + Daily Goal ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* Continue Reading */}
              <motion.div variants={fadeUp} initial="hidden" animate="show">
                {lastReadSurahInfo ? (
                  <Card
                    className="cursor-pointer hover:shadow-lg transition-all duration-200 border-0 shadow-sm h-full"
                    onClick={() => handleSurahClick(lastReadSurah!)}
                  >
                    <div className="p-5 flex flex-col h-full">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-900/30 flex items-center justify-center">
                          <Clock className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Continue Reading</p>
                          <p className="text-[11px] text-muted-foreground">Pick up where you left off</p>
                        </div>
                      </div>
                      <div className="flex-1 flex items-center gap-4">
                        <div className="text-center">
                          <p className="text-3xl font-arabic text-foreground/90" dir="rtl">{lastReadSurahInfo.name}</p>
                          <p className="text-sm font-semibold text-foreground mt-1">{lastReadSurahInfo.englishName}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">Ayah {lastReadAyah || 1} of {lastReadSurahInfo.numberOfAyahs}</p>
                        </div>
                      </div>
                      <div className="mt-4 inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors w-full">
                        <ArrowRight className="h-3.5 w-3.5" />
                        <span>Resume Reading</span>
                      </div>
                    </div>
                  </Card>
                ) : (
                  <Card className="border-0 shadow-sm h-full">
                    <div className="p-5 flex flex-col items-center justify-center h-full text-center min-h-[180px]">
                      <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mb-3">
                        <BookOpen className="h-7 w-7 text-muted-foreground/30" />
                      </div>
                      <p className="text-sm font-medium text-foreground/80">Start Your Journey</p>
                      <p className="text-xs text-muted-foreground mt-1">Begin reading the Holy Quran</p>
                      <button
                        onClick={() => handleSurahClick(1)}
                        className="mt-4 inline-flex items-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-5 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Start with Al-Fatihah</span>
                      </button>
                    </div>
                  </Card>
                )}
              </motion.div>

              {/* Daily Goal + Streak */}
              <motion.div variants={fadeUp} initial="hidden" animate="show">
                <Card className="border-0 shadow-sm h-full">
                  <div className="p-5 flex flex-col h-full">
                    <div className="flex items-center gap-2 mb-4">
                      <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-900/30 flex items-center justify-center">
                        <Flame className="h-4.5 w-4.5 text-orange-500 dark:text-orange-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">Daily Goal</p>
                        <p className="text-[11px] text-muted-foreground">
                          {streak > 0 ? `${streak} day streak` : 'Start your streak today!'}
                        </p>
                      </div>
                      {streak > 0 && (
                        <div className="ml-auto">
                          <span className="text-lg">🔥</span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-5 flex-1">
                      {/* Circular progress */}
                      <div className="relative w-20 h-20 flex-shrink-0">
                        <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                          <path
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            className="text-muted/40"
                          />
                          <path
                            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                            strokeDasharray={`${dailyGoal.percent}, 100`}
                            className="text-emerald-500"
                            style={{ transition: 'stroke-dasharray 0.5s ease' }}
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-lg font-bold text-foreground leading-none">{dailyGoal.percent}%</span>
                          <span className="text-[9px] text-muted-foreground">complete</span>
                        </div>
                      </div>

                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-foreground">{dailyGoal.read}</span>
                          <span className="text-sm text-muted-foreground">/ {dailyGoal.goal} verses</span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div
                            className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(dailyGoal.percent, 100)}%` }}
                          />
                        </div>
                        {dailyGoal.percent >= 100 ? (
                          <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                            <Star className="h-3 w-3" /> Goal complete!
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground">{dailyGoal.goal - dailyGoal.read} more verses to go</p>
                        )}
                        {totalDays > 0 && (
                          <p className="text-[10px] text-muted-foreground/60">{totalDays} total reading days</p>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            </div>

            {/* ── Reading Progress (full width) ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              <Card className="border-0 shadow-sm">
                <div className="p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                        <Target className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">Reading Progress</p>
                        <p className="text-[11px] text-muted-foreground">{surahsStarted} of 114 surahs started</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-3xl font-bold text-foreground leading-none">{readPercent}<span className="text-sm font-normal text-muted-foreground ml-0.5">%</span></p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{readCount.toLocaleString()} / {totalAyahs.toLocaleString()} verses</p>
                    </div>
                  </div>
                  <div className="relative">
                    <Progress value={readPercent} className="h-3 bg-muted/60 rounded-full" />
                    <div
                      className="absolute top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-emerald-500 border-2 border-background shadow-sm transition-all duration-500"
                      style={{ left: `calc(${Math.min(readPercent, 100)}% - 8px)` }}
                    />
                  </div>
                  <div className="flex justify-between mt-2 text-[10px] text-muted-foreground">
                    <span>{Math.round(readCount / 20)} pages estimated</span>
                    <span>604 pages total</span>
                  </div>
                </div>
              </Card>
            </motion.div>

            {/* ── Quick Actions Grid ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-5">
              <h2 className="text-sm font-semibold text-foreground mb-3 px-0.5">Quick Actions</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.id}
                      onClick={() => handleNav(action.id)}
                      className="group flex items-center gap-3 p-3.5 rounded-xl bg-card border border-border/50 hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-all duration-200 text-left"
                    >
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${action.gradient} flex items-center justify-center shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform`}>
                        <Icon className="h-4.5 w-4.5 text-white" />
                      </div>
                      <span className="text-sm font-medium text-foreground truncate">{action.label}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            {/* ── Recently Read Surahs ── */}
            {recentSurahs.length > 0 && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="flex items-center justify-between mb-3 px-0.5">
                  <h2 className="text-sm font-semibold text-foreground">Recently Read</h2>
                  <button
                    onClick={() => handleNav('surah-list')}
                    className="text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline flex items-center gap-0.5"
                  >
                    View all <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
                  {recentSurahs.map((surah) => {
                    const surahReadCount = readVerses.filter(v => parseInt(v.split(':')[0]) === surah.number).length;
                    const surahProgress = surah.numberOfAyahs > 0 ? (surahReadCount / surah.numberOfAyahs) * 100 : 0;
                    return (
                      <button
                        key={surah.number}
                        onClick={() => handleSurahClick(surah.number)}
                        className="flex-shrink-0 w-[160px] sm:w-[170px] p-3.5 rounded-xl bg-card border border-border/50 hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-all duration-200 text-left group"
                      >
                        <div className="flex items-center gap-2.5 mb-2">
                          <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{surah.number}</span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">{surah.englishName}</p>
                            <p className="text-lg font-arabic text-foreground/70 leading-tight" dir="rtl">{surah.name}</p>
                          </div>
                        </div>
                        {surahProgress > 0 && (
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full transition-all"
                              style={{ width: `${Math.min(surahProgress, 100)}%` }}
                            />
                          </div>
                        )}
                        <p className="text-[10px] text-muted-foreground mt-1.5">{surah.numberOfAyahs} verses · {Math.round(surahProgress)}%</p>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {/* ── Bookmarks Preview ── */}
            {bookmarks.length > 0 && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="flex items-center justify-between mb-3 px-0.5">
                  <h2 className="text-sm font-semibold text-foreground">Recent Bookmarks</h2>
                  <button
                    onClick={() => handleNav('bookmarks')}
                    className="text-xs text-emerald-600 dark:text-emerald-400 font-medium hover:underline flex items-center gap-0.5"
                  >
                    View all <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
                <div className="space-y-2">
                  {bookmarks.slice(-3).reverse().map((bm) => {
                    const info = getSurahByNumber(bm.surahNumber);
                    return (
                      <button
                        key={bm.id}
                        onClick={() => handleSurahClick(bm.surahNumber)}
                        className="w-full flex items-center gap-3 p-3 rounded-xl bg-card border border-border/50 hover:shadow-md hover:border-emerald-200 dark:hover:border-emerald-800/60 transition-all duration-200 text-left group"
                      >
                        <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-900/20 flex items-center justify-center flex-shrink-0">
                          <Heart className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-foreground truncate">{info?.englishName || `Surah ${bm.surahNumber}`}</p>
                          <p className="text-xs text-muted-foreground">Ayah {bm.ayahNumber}</p>
                        </div>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-muted-foreground transition-colors" />
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}