'use client';

import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { BookOpen, CheckCircle2, ArrowLeft, ArrowRight, Eye, ChevronLeft, Trophy, Star, RotateCcw, Loader2, Pause, Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardButton } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { surahs, getSurahByNumber, toArabicNumerals } from '@/data/surahs';
import { ayahAudioUrl, getAbsoluteAyahNumber } from '@/lib/audio-cache';
import {
  clearSurahProgress,
  completedAyahsFor,
  loadMemorizationProgress,
  markAyahComplete,
  saveMemorizationProgress,
  type MemorizationProgress,
} from '@/lib/memorization-progress';
import { useQuranStore } from '@/stores/useQuranStore';
import { useT } from '@/lib/i18n';

type Difficulty = 'easy' | 'medium' | 'hard';

/** Playback repeats offered beside the audio control. */
const REPEAT_OPTIONS: readonly number[] = [1, 3, 5, Infinity];

interface SurahAyah {
  numberInSurah: number;
  text: string;
}

interface SurahApiResponse {
  code: number;
  status: string;
  data: {
    number: number;
    ayahs: SurahAyah[];
  };
  translation?: {
    number: number;
    ayahs: { numberInSurah: number; text: string }[];
  } | null;
}

// Seeded pseudo-random number generator for consistent word hiding
function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807 + 0) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getHiddenIndices(wordCount: number, ayahNum: number, difficulty: Difficulty): Set<number> {
  const percentages: Record<Difficulty, number> = { easy: 0.3, medium: 0.5, hard: 0.7 };
  const hideCount = Math.max(1, Math.floor(wordCount * percentages[difficulty]));

  // Create seed from ayah number and difficulty
  const diffSeed: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };
  const seed = ayahNum * 1000 + diffSeed[difficulty] * 100 + wordCount;
  const rand = seededRandom(seed);

  const indices = new Set<number>();
  // Never hide the first word (Bismillah or first word of ayah)
  const candidates: number[] = [];
  for (let i = 1; i < wordCount; i++) {
    candidates.push(i);
  }

  // Shuffle candidates using seeded random
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (let i = 0; i < Math.min(hideCount, candidates.length); i++) {
    indices.add(candidates[i]);
  }

  return indices;
}

export default function MemorizationView() {
  const t = useT();
  const selectedReciter = useQuranStore((s) => s.settings.selectedReciter);
  const [selectedSurah, setSelectedSurah] = useState<number | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const [currentAyahIndex, setCurrentAyahIndex] = useState(0);
  const [revealedWords, setRevealedWords] = useState<Record<string, Set<number>>>({});
  const [showAll, setShowAll] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [repeat, setRepeat] = useState(1);
  const repeatRef = useRef(1);
  const playsRef = useRef(0);
  const progressRef = useRef<MemorizationProgress | null>(null);
  const [completedAyahs, setCompletedAyahs] = useState<number[]>([]);
  const [savedCounts, setSavedCounts] = useState<Record<number, number>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const getProgress = useCallback(() => {
    progressRef.current ??= loadMemorizationProgress();
    return progressRef.current;
  }, []);

  // Refresh the per-surah badges whenever the selection screen is shown, so
  // returning from practice or clearing progress is reflected immediately.
  useEffect(() => {
    if (selectedSurah !== null) return;
    const counts: Record<number, number> = {};
    for (const [key, value] of Object.entries(getProgress().surahs)) {
      counts[Number(key)] = value.completed.length;
    }
    setSavedCounts(counts);
  }, [selectedSurah, getProgress]);

  // The repeat control can change mid-play; the ended handler reads the live
  // value so a new count applies without restarting the ayah.
  useEffect(() => {
    repeatRef.current = repeat;
  }, [repeat]);

  // Fetch surah data
  const { data: surahData, isLoading, isError } = useQuery<SurahApiResponse>({
    queryKey: ['memorization-surah', selectedSurah],
    queryFn: async () => {
      const res = await fetch(
        `/api/quran/surah/${selectedSurah}?edition=quran-uthmani&translations=en.sahih`
      );
      if (!res.ok) throw new Error('Failed to fetch surah');
      return res.json();
    },
    enabled: selectedSurah !== null,
    staleTime: 1000 * 60 * 30,
  });

  const ayahs = surahData?.data?.ayahs ?? [];
  const translationAyahs = surahData?.translation?.ayahs ?? [];
  const currentAyah = ayahs[currentAyahIndex];
  const currentTranslation = translationAyahs[currentAyahIndex]?.text ?? '';

  // Parse words for current ayah
  const words = useMemo(() => {
    if (!currentAyah) return [];
    // Split Arabic text by spaces, preserving verse number marker at end
    const text = currentAyah.text;
    const words = text.split(/\s+/);
    return words;
  }, [currentAyah]);

  // Get hidden indices for current ayah
  const hiddenIndices = useMemo(() => {
    if (!currentAyah || words.length === 0) return new Set<number>();
    return getHiddenIndices(words.length, currentAyah.numberInSurah, difficulty);
  }, [currentAyah, words.length, difficulty]);

  // Compute revealed words key
  const ayahKey = currentAyah ? `ayah-${currentAyah.numberInSurah}` : '';
  const currentRevealed = revealedWords[ayahKey] ?? new Set<number>();

  // Score calculation
  const totalHiddenWords = useMemo(() => {
    return ayahs.reduce((total, ayah) => {
      const ayahWords = ayah.text.split(/\s+/);
      const hidden = getHiddenIndices(ayahWords.length, ayah.numberInSurah, difficulty);
      return total + hidden.size;
    }, 0);
  }, [ayahs, difficulty]);

  const totalRevealedWords = useMemo(() => {
    return ayahs.reduce((total, ayah) => {
      const key = `ayah-${ayah.numberInSurah}`;
      const revealed = revealedWords[key];
      if (!revealed) return total;
      const ayahWords = ayah.text.split(/\s+/);
      const hidden = getHiddenIndices(ayahWords.length, ayah.numberInSurah, difficulty);
      let count = 0;
      hidden.forEach(idx => {
        if (revealed.has(idx)) count++;
      });
      return total + count;
    }, 0);
  }, [ayahs, revealedWords, difficulty]);

  // Check if all ayahs completed
  const allCompleted = useMemo(() => {
    if (ayahs.length === 0) return false;
    return ayahs.every(ayah => {
      const key = `ayah-${ayah.numberInSurah}`;
      const revealed = revealedWords[key];
      if (!revealed) return false;
      const ayahWords = ayah.text.split(/\s+/);
      const hidden = getHiddenIndices(ayahWords.length, ayah.numberInSurah, difficulty);
      return hidden.size > 0 && [...hidden].every(idx => revealed.has(idx));
    });
  }, [ayahs, revealedWords, difficulty]);

  // Handlers
  const handleWordClick = useCallback((wordIndex: number) => {
    setRevealedWords(prev => {
      const key = ayahKey;
      const existing = prev[key] ? new Set(prev[key]) : new Set<number>();
      existing.add(wordIndex);
      return { ...prev, [key]: existing };
    });
  }, [ayahKey]);

  const handleRevealAll = useCallback(() => {
    setRevealedWords(prev => {
      const key = ayahKey;
      const existing = prev[key] ? new Set(prev[key]) : new Set<number>();
      hiddenIndices.forEach(idx => existing.add(idx));
      return { ...prev, [key]: existing };
    });
  }, [ayahKey, hiddenIndices]);

  const handleDifficultyChange = useCallback((d: Difficulty) => {
    setDifficulty(d);
    setRevealedWords({});
  }, []);

  const handleSelectSurah = useCallback((num: number) => {
    setSelectedSurah(num);
    setCurrentAyahIndex(0);
    setRevealedWords({});
    setDifficulty('medium');
    setCompletedAyahs(completedAyahsFor(getProgress(), num));
  }, [getProgress]);

  const handleBackToSelection = useCallback(() => {
    setSelectedSurah(null);
    setCurrentAyahIndex(0);
    setRevealedWords({});
    setCompletedAyahs([]);
  }, []);

  const handlePrevAyah = useCallback(() => {
    setCurrentAyahIndex(prev => Math.max(0, prev - 1));
  }, []);

  const handleNextAyah = useCallback(() => {
    setCurrentAyahIndex(prev => Math.min(ayahs.length - 1, prev + 1));
  }, [ayahs.length]);

  const handleReset = useCallback(() => {
    setRevealedWords({});
    setCurrentAyahIndex(0);
  }, []);

  const stopAyahAudio = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audioRef.current = null;
    }
    setIsPlaying(false);
    setAudioLoading(false);
  }, []);

  // Stop playback when the ayah changes (or the view unmounts) so the audio
  // never keeps reciting a verse the learner has moved past.
  useEffect(() => {
    stopAyahAudio();
    setAudioError(false);
  }, [currentAyahIndex, stopAyahAudio]);
  useEffect(() => stopAyahAudio, [stopAyahAudio]);

  const toggleAyahAudio = useCallback(() => {
    if (!selectedSurah || !currentAyah) return;
    if (audioRef.current) {
      stopAyahAudio();
      return;
    }
    setAudioError(false);
    setAudioLoading(true);
    playsRef.current = 1;
    const audio = new Audio(
      ayahAudioUrl(selectedReciter, getAbsoluteAyahNumber(selectedSurah, currentAyah.numberInSurah))
    );
    audioRef.current = audio;
    audio.addEventListener('playing', () => {
      setIsPlaying(true);
      setAudioLoading(false);
    });
    audio.addEventListener('ended', () => {
      const target = repeatRef.current;
      if (target === Infinity || playsRef.current < target) {
        playsRef.current += 1;
        audio.currentTime = 0;
        void audio.play().catch(() => {
          setAudioError(true);
          setIsPlaying(false);
          setAudioLoading(false);
          audioRef.current = null;
        });
        return;
      }
      setIsPlaying(false);
      setAudioLoading(false);
      audioRef.current = null;
    });
    audio.addEventListener('error', () => {
      setAudioError(true);
      setIsPlaying(false);
      setAudioLoading(false);
      audioRef.current = null;
    });
    void audio.play().catch(() => {
      setAudioError(true);
      setIsPlaying(false);
      setAudioLoading(false);
      audioRef.current = null;
    });
  }, [currentAyah, selectedSurah, selectedReciter, stopAyahAudio]);

  const cycleRepeat = useCallback(() => {
    setRepeat((current) => {
      const index = REPEAT_OPTIONS.indexOf(current);
      return REPEAT_OPTIONS[(index + 1) % REPEAT_OPTIONS.length];
    });
  }, []);

  const handleClearProgress = useCallback(() => {
    if (!selectedSurah) return;
    progressRef.current = clearSurahProgress(getProgress(), selectedSurah);
    saveMemorizationProgress(progressRef.current);
    setCompletedAyahs([]);
  }, [selectedSurah, getProgress]);

  // Filtered surahs for selection
  const filteredSurahs = useMemo(() => {
    if (showAll) return surahs;
    return surahs.filter(s => s.numberOfAyahs <= 20);
  }, [showAll]);

  // Current ayah completion check
  const isCurrentAyahComplete = useMemo(() => {
    if (hiddenIndices.size === 0) return false;
    return [...hiddenIndices].every(idx => currentRevealed.has(idx));
  }, [hiddenIndices, currentRevealed]);

  // Persist each ayah the first time it is fully recalled, so leaving the
  // screen no longer loses the practice history.
  useEffect(() => {
    if (!selectedSurah || !currentAyah || !isCurrentAyahComplete) return;
    const ayah = currentAyah.numberInSurah;
    if (completedAyahsFor(getProgress(), selectedSurah).includes(ayah)) return;
    progressRef.current = markAyahComplete(getProgress(), selectedSurah, ayah);
    saveMemorizationProgress(progressRef.current);
    setCompletedAyahs(completedAyahsFor(progressRef.current, selectedSurah));
  }, [selectedSurah, currentAyah, isCurrentAyahComplete, getProgress]);

  // ─── RENDER: Selection Phase ───────────────────────────────────
  if (selectedSurah === null) {
    return (
      <div className="flex flex-col h-full min-h-0">
        {/* ═══════════ SINGLE SCROLLABLE CONTAINER ═══════════ */}
        <div className="flex-1 min-h-0 overflow-y-auto">
        {/* ═══════════ HERO SECTION ═══════════ */}
        <header className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-5 lg:pt-6 pb-7 text-white relative overflow-hidden">
          {/* Subtle Islamic geometric pattern overlay */}
          <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
          }} />
          {/* Gradient depth overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none" />
          <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
            <div className="flex items-center gap-3 mb-2">
              <div>
                <div className="flex items-center gap-3">
                  <BookOpen className="h-6 w-6 text-cyan-300" />
                  <h1 className="text-2xl font-bold">{t('quran.memorization')}</h1>
                </div>
                <p className="text-cyan-100/80 text-sm">
                  {t('quran.memorizationSubtitle')}
                </p>
              </div>
              <span className="text-2xl font-bold font-arabic text-white/30 ml-auto" dir="rtl">الحفظ</span>
            </div>
          </div>
        </header>

        {/* Toggle */}
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto w-full px-4 pt-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">
              {t('quran.showingSurahs', { count: filteredSurahs.length })}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAll(prev => !prev)}
              className="text-emerald-700 border-emerald-300 hover:bg-emerald-50"
            >
              {showAll ? t('quran.shortSurahs') : t('quran.allSurahs')}
            </Button>
          </div>
        </div>

        {/* Surah Grid */}
        <main className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto w-full px-4 pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <AnimatePresence mode="popLayout">
              {filteredSurahs.map(surah => {
                const savedCount = savedCounts[surah.number] ?? 0;
                const complete = savedCount >= surah.numberOfAyahs;
                return (
                <motion.div
                  key={surah.number}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                >
                  <CardButton
                    className="border-border/50 cursor-pointer hover:shadow-lg hover:shadow-emerald-100/50 transition-all duration-200 hover:-translate-y-0.5 overflow-hidden"
                    onClick={() => handleSelectSurah(surah.number)}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-700 flex items-center justify-center">
                          <span className="text-white font-bold text-sm font-arabic">
                            {toArabicNumerals(surah.number)}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-arabic text-lg font-semibold text-foreground truncate">
                              {surah.name}
                            </p>
                            {savedCount > 0 ? (
                              <Badge
                                variant="secondary"
                                className={`text-xs flex-shrink-0 ${
                                  complete
                                    ? 'bg-emerald-600 text-white hover:bg-emerald-600'
                                    : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                {complete && <CheckCircle2 className="h-3 w-3 me-1" />}
                                {savedCount}/{surah.numberOfAyahs}
                              </Badge>
                            ) : (
                              <Badge
                                variant="secondary"
                                className="text-xs bg-emerald-100 text-emerald-700 hover:bg-emerald-100 flex-shrink-0"
                              >
                                {surah.numberOfAyahs}
                              </Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground truncate">
                            {surah.englishName}
                          </p>
                          <p className="text-xs text-muted-foreground/70 truncate">
                            {surah.englishNameTranslation}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </CardButton>
                </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </main>
        </div>
      </div>
    );
  }

  // ─── RENDER: Practice Phase ───────────────────────────────────
  const surahInfo = getSurahByNumber(selectedSurah);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ═══════════ SINGLE SCROLLABLE CONTAINER ═══════════ */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      {/* ═══════════ HERO SECTION ═══════════ */}
      <header className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-5 lg:pt-6 pb-7 text-white relative overflow-hidden">
        {/* Subtle Islamic geometric pattern overlay */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />
        {/* Gradient depth overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none" />
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
          {/* Back button and surah name */}
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={handleBackToSelection}
              className="text-white/80 hover:text-white hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              {t('common.back')}
            </Button>
            <div className="text-right">
              <p className="font-arabic text-xl font-bold">{surahInfo?.name}</p>
              <p className="text-cyan-100/80 text-xs">{surahInfo?.englishName}</p>
            </div>
          </div>

          {/* Difficulty selector */}
          <div className="flex items-center gap-2 mb-3">
            <span className="text-cyan-100/80 text-xs mr-1">{t('quran.difficulty')}:</span>
            {(['easy', 'medium', 'hard'] as Difficulty[]).map(d => (
              <Button
                key={d}
                size="sm"
                variant={difficulty === d ? 'default' : 'ghost'}
                onClick={() => handleDifficultyChange(d)}
                className={
                  difficulty === d
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-7 px-3'
                    : 'text-white/70 hover:text-white hover:bg-white/10 text-xs h-7 px-3'
                }
              >
                {t(`quran.${d}`)}
              </Button>
            ))}
          </div>

          {/* Score */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm">
              <Star className="h-4 w-4 text-yellow-300" />
              <span className="text-cyan-100">
                {t('quran.wordsRevealed', { done: totalRevealedWords, total: totalHiddenWords })}
              </span>
            </div>
            <div className="text-right">
              <div className="text-xs text-cyan-300">
                {t('quran.ayahOfTotal', {
                  ayah: currentAyah ? toArabicNumerals(currentAyah.numberInSurah) : '-',
                  total: toArabicNumerals(ayahs.length),
                })}
              </div>
              <div className="text-[11px] text-cyan-100/80">
                {t('quran.memorizedAyahs', {
                  done: completedAyahs.length,
                  total: ayahs.length,
                })}
              </div>
              {completedAyahs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearProgress}
                  className="text-[11px] text-cyan-200/80 underline underline-offset-2 hover:text-white"
                >
                  {t('quran.clearMemorization')}
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Ayah progress dots */}
      <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto w-full px-4 mt-3">
        <div className="flex flex-wrap gap-1.5 justify-center">
          {ayahs.map((ayah, idx) => {
            const key = `ayah-${ayah.numberInSurah}`;
            const revealed = revealedWords[key];
            const ayahWords = ayah.text.split(/\s+/);
            const hidden = getHiddenIndices(ayahWords.length, ayah.numberInSurah, difficulty);
            const isComplete =
              (revealed && hidden.size > 0 && [...hidden].every(h => revealed.has(h))) ||
              completedAyahs.includes(ayah.numberInSurah);
            const isCurrent = idx === currentAyahIndex;

            return (
              <button
                key={key}
                onClick={() => setCurrentAyahIndex(idx)}
                className={`w-2.5 h-2.5 rounded-full transition-all duration-200 ${
                  isComplete
                    ? 'bg-emerald-500 scale-110'
                    : isCurrent
                      ? 'bg-emerald-400 ring-2 ring-emerald-300'
                      : 'bg-muted-foreground/20'
                }`}
                aria-label={`Ayah ${ayah.numberInSurah}`}
              />
            );
          })}
        </div>
      </div>

      {/* Content area */}
      <main ref={scrollRef} className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto w-full px-4 py-4">
        {isLoading ? (
          // Loading skeleton
          <div className="space-y-4 mt-8">
            <Skeleton className="h-8 w-3/4 mx-auto" />
            <Skeleton className="h-8 w-2/3 mx-auto" />
            <Skeleton className="h-8 w-4/5 mx-auto" />
            <div className="mt-6">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6 mt-2" />
            </div>
          </div>
        ) : isError || !currentAyah ? (
          <Card className="mt-8 border-destructive/30">
            <CardContent className="p-6 text-center">
              <p className="text-destructive">{t('quran.memorizationLoadFailed')}</p>
              <Button
                variant="outline"
                className="mt-3"
                onClick={handleBackToSelection}
              >
                {t('common.back')}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <AnimatePresence mode="wait">
            <motion.div
              key={currentAyah.numberInSurah}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.25 }}
            >
              {/* Ayah label + per-ayah audio */}
              <div className="flex items-center justify-center gap-2 mb-6 mt-4">
                <Badge
                  variant="outline"
                  className="text-sm border-emerald-300 text-emerald-700 px-4 py-1"
                >
                  <span className="font-arabic text-base ml-1">
                    {toArabicNumerals(currentAyah.numberInSurah)}
                  </span>
                  <span className="text-xs ml-2">{t('quran.ayah')} {currentAyah.numberInSurah}</span>
                </Badge>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={toggleAyahAudio}
                  aria-label={isPlaying ? t('quran.pause') : t('quran.play')}
                  aria-pressed={isPlaying}
                  className="h-8 w-8 border-emerald-300 text-emerald-700 hover:bg-emerald-50"
                >
                  {audioLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4" />
                  )}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={cycleRepeat}
                  aria-label={`${t('quran.repeat')} ${repeat === Infinity ? '∞' : `${repeat}×`}`}
                  className="h-8 px-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 tabular-nums"
                >
                  {repeat === Infinity ? '∞' : `${repeat}×`}
                </Button>
              </div>
              {audioError && (
                <p className="text-center text-xs text-destructive -mt-3 mb-3">
                  {t('common.error')}
                </p>
              )}

              {/* Arabic text with hidden words */}
              <div
                dir="rtl"
                className="font-arabic text-2xl sm:text-3xl leading-loose text-center p-6 bg-card rounded-2xl border border-border/50 shadow-sm"
              >
                {words.map((word, idx) => {
                  const isHidden = hiddenIndices.has(idx);
                  const isRevealed = currentRevealed.has(idx);
                  const showWord = !isHidden || isRevealed;

                  // Show completion checkmark at end of ayah if all revealed
                  if (idx === words.length - 1 && isCurrentAyahComplete) {
                    return (
                      <span key={idx} className="inline-flex items-center gap-1">
                        <motion.span
                          initial={isRevealed && isHidden ? { scale: 0.8, opacity: 0.5 } : false}
                          animate={{ scale: 1, opacity: 1 }}
                          transition={{ duration: 0.2 }}
                        >
                          {word}
                        </motion.span>
                        <motion.span
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ delay: 0.3, type: 'spring', stiffness: 300 }}
                        >
                          <CheckCircle2 className="inline h-5 w-5 text-emerald-500 mr-1" />
                        </motion.span>
                      </span>
                    );
                  }

                  if (isHidden && !isRevealed) {
                    return (
                      <motion.button
                        key={idx}
                        onClick={() => handleWordClick(idx)}
                        className="inline-block px-2 py-0.5 mx-0.5 rounded-lg bg-emerald-100 text-emerald-600 cursor-pointer hover:bg-emerald-200 transition-colors duration-150 select-none"
                        whileTap={{ scale: 0.9 }}
                        initial={{ opacity: 0.8 }}
                        animate={{ opacity: 1 }}
                        aria-label={t('quran.hiddenWordReveal')}
                      >
                        ●●●
                      </motion.button>
                    );
                  }

                  return (
                    <motion.span
                      key={idx}
                      className="inline-block"
                      initial={isRevealed && isHidden ? { scale: 0.8, opacity: 0.5 } : false}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.25, ease: 'easeOut' }}
                    >
                      {word}
                    </motion.span>
                  );
                })}
              </div>

              {/* Translation */}
              {currentTranslation && (
                <div className="mt-4 px-2">
                  <p className="text-sm text-muted-foreground leading-relaxed text-center italic">
                    {currentTranslation}
                  </p>
                </div>
              )}

              {/* Current ayah status */}
              <div className="flex items-center justify-center gap-3 mt-4">
                {isCurrentAyahComplete && (
                  <motion.p
                    initial={{ opacity: 0, y: 5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-sm text-emerald-600 font-medium"
                  >
                    <CheckCircle2 className="inline h-4 w-4 mr-1" />
                    {t('quran.ayahComplete')}
                  </motion.p>
                )}
                {!isCurrentAyahComplete && hiddenIndices.size > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {t('quran.wordsRevealed', {
                      done: currentRevealed.size,
                      total: hiddenIndices.size,
                    })}
                  </p>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        )}

        {/* Celebration card */}
        <AnimatePresence>
          {allCompleted && !isLoading && (
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              transition={{ duration: 0.4, type: 'spring' }}
              className="mt-6"
            >
              <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 overflow-hidden">
                <CardContent className="p-6 text-center">
                  <motion.div
                    initial={{ rotate: -10, scale: 0 }}
                    animate={{ rotate: 0, scale: 1 }}
                    transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
                  >
                    <Trophy className="h-12 w-12 text-emerald-500 mx-auto mb-3" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-emerald-800 mb-1">{t('quran.mashaAllah')}</h3>
                  <p className="text-sm text-emerald-700 mb-4">
                    {t('quran.completedSurah', {
                      surah: surahInfo?.name ?? '',
                      english: surahInfo?.englishName ?? '',
                    })}
                  </p>
                  <div className="flex items-center justify-center gap-6 mb-4">
                    <div className="text-center">
                      <p className="text-2xl font-bold text-emerald-600">
                        {toArabicNumerals(ayahs.length)}
                      </p>
                      <p className="text-xs text-emerald-600/70">{t('quran.ayahs')}</p>
                    </div>
                    <div className="w-px h-8 bg-emerald-200" />
                    <div className="text-center">
                      <p className="text-2xl font-bold text-emerald-600">
                        {totalRevealedWords}
                      </p>
                      <p className="text-xs text-emerald-600/70">{t('quran.wordsRecalled')}</p>
                    </div>
                    <div className="w-px h-8 bg-emerald-200" />
                    <div className="text-center">
                      <p className="text-2xl font-bold text-emerald-600 capitalize">
                        {t(`quran.${difficulty}`)}
                      </p>
                      <p className="text-xs text-emerald-600/70">{t('quran.difficulty')}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      variant="outline"
                      className="border-emerald-300 text-emerald-700 hover:bg-emerald-100"
                      onClick={handleReset}
                    >
                      <RotateCcw className="h-4 w-4 mr-1" />
                      {t('quran.practiceAgain')}
                    </Button>
                    <Button
                      className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={handleBackToSelection}
                    >
                      <BookOpen className="h-4 w-4 mr-1" />
                      {t('quran.anotherSurah')}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      </div>

      {/* Bottom navigation */}
      <footer className="sticky bottom-0 bg-background/95 backdrop-blur-sm border-t border-border/50 pb-2 pt-2">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 flex items-center justify-between">
          <Button
            variant="outline"
            size="sm"
            onClick={handlePrevAyah}
            disabled={currentAyahIndex === 0}
            className="gap-1"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">{t('common.previous')}</span>
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleRevealAll}
            disabled={isCurrentAyahComplete || isLoading}
            className="gap-1 text-emerald-700 border-emerald-300 hover:bg-emerald-50"
          >
            <Eye className="h-4 w-4" />
            {t('quran.revealAll')}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={handleNextAyah}
            disabled={currentAyahIndex >= ayahs.length - 1}
            className="gap-1"
          >
            <span className="hidden sm:inline">{t('common.next')}</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </footer>
    </div>
  );
}