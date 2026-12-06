'use client';

import { useEffect, useRef, useMemo, useState, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Bookmark, BookmarkCheck, Play, ArrowUp, BookOpen, Copy, Check, Share2, Info, BookText, SlidersHorizontal, Palette, Download, RotateCcw, Languages } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useQuranStore } from '@/stores/useQuranStore';
import { useDevToolsStore } from '@/stores/useDevToolsStore';
import { getSurahByNumber, toArabicNumerals, getJuzForVerse, surahs, translationOptions, getLangFlag } from '@/data/surahs';
import type { SurahData, EditionVerse } from '@/lib/quran-types';
import { toast } from 'sonner';
import SurahInfoPanel from '@/components/quran/SurahInfoPanel';
import TafsirPanel from '@/components/quran/TafsirPanel';
import ShareSheet from '@/components/quran/ShareSheet';
import TajweedLegend from '@/components/quran/TajweedLegend';
import { parseTajweedHTML, getTajweedColor } from '@/lib/tajweed-renderer';
import { getCachedTranslations, getCachedSurah, cacheSurah, type CachedSurah } from '@/lib/translation-cache';
import { AnimatePresence, motion } from 'framer-motion';
import { useT } from '@/lib/i18n';

export default function ReaderView() {
  const {
    currentSurah, setCurrentSurah, setCurrentView,
    setCurrentSurahData, setTranslationData,
    addBookmark, removeBookmark, isBookmarked,
    bookmarks, settings, setLastRead,
    setIsPlaying, setCurrentPlayingAyah, currentPlayingAyah,
    setSidebarOpen, markVerseRead, isVerseRead, markTodayRead,
    updateSettings,
  } = useQuranStore();
  const t = useT();

  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<number | null>(null);
  const lastScrollTop = useRef(0);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [copiedAyah, setCopiedAyah] = useState<number | null>(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showJumpDialog, setShowJumpDialog] = useState(false);
  const [tafsirAyah, setTafsirAyah] = useState<number | null>(null);
  const [shareAyah, setShareAyah] = useState<{surah: number, ayah: number, arabic: string, translation?: string} | null>(null);
  const [showTajweedLegend, setShowTajweedLegend] = useState(false);
  const [showTranslationPicker, setShowTranslationPicker] = useState(false);

  const surahInfo = getSurahByNumber(currentSurah);

  const translationIds = Array.isArray(settings.selectedTranslations)
    ? settings.selectedTranslations
    : settings.selectedTranslations
      ? [String(settings.selectedTranslations)]
      : ['en.sahih'];
  const translationIdsStr = translationIds.join(',');

  // Query that checks IndexedDB cache first for instant offline loading
  const queryClient = useQueryClient();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['surah', currentSurah, translationIdsStr],
    queryFn: async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);
      try {
        // 1. Try loading translations from IndexedDB cache (instant, works offline)
        const cachedTranslations = await getCachedTranslations(currentSurah, translationIds);
        const cachedIds = new Set(cachedTranslations.map(c => c.id));
        const missingIds = translationIds.filter(id => !cachedIds.has(id));
        const allCached = missingIds.length === 0;

        // The Download Center stores the Arabic text under the edition id
        // ('quran-uthmani'); older sessions wrote 'quran-uthmani-cache'.
        const arabicCached =
          (await getCachedSurah(currentSurah, 'quran-uthmani')) ??
          (await getCachedSurah(currentSurah, 'quran-uthmani-cache'));

        // 2. If ALL translations are cached, only fetch Arabic text (works offline after first load)
        if (allCached) {
          if (arabicCached) {
            // Fully offline — no API call needed!
            return {
              data: arabicCached as unknown as SurahData,
              translations: cachedTranslations.map(c => ({ id: c.id, data: c.data as unknown as SurahData })),
              translation: cachedTranslations[0]?.data as unknown as SurahData || null,
            };
          }

          // Only fetch Arabic text (no translations needed)
          const res = await fetch(`/api/quran/surah/${currentSurah}?edition=quran-uthmani&translations=en.sahih`, { signal: controller.signal });
          if (!res.ok) throw new Error('Failed to fetch');
          const result = await res.json() as {
            data: SurahData;
            translations: { id: string; data: SurahData }[];
          };

          // Cache Arabic text for future offline use
          cacheSurah(currentSurah, 'quran-uthmani', result.data as unknown as CachedSurah);

          return {
            data: result.data,
            translations: cachedTranslations.map(c => ({ id: c.id, data: c.data as unknown as SurahData })),
            translation: cachedTranslations[0]?.data as unknown as SurahData || null,
          };
        }

        // 3. Some translations missing — fetch Arabic + missing translations from API
        try {
          const res = await fetch(
            `/api/quran/surah/${currentSurah}?edition=quran-uthmani&translations=${missingIds.join(',')}`,
            { signal: controller.signal }
          );
          if (!res.ok) throw new Error('Failed to fetch');
          const result = await res.json() as {
            data: SurahData;
            translations: { id: string; data: SurahData }[];
            translation: SurahData | null;
          };

          // Cache newly fetched translations + Arabic for future offline use
          cacheSurah(currentSurah, 'quran-uthmani', result.data as unknown as CachedSurah);
          for (const t of result.translations) {
            cacheSurah(currentSurah, t.id, t.data as unknown as CachedSurah);
          }

          // Merge cached + fetched translations
          const allTranslations = [
            ...cachedTranslations.map(c => ({ id: c.id, data: c.data as unknown as SurahData })),
            ...result.translations,
          ];

          return {
            data: result.data,
            translations: allTranslations,
            translation: allTranslations[0]?.data || null,
          };
        } catch (error) {
          // Offline / upstream failure: render the downloaded Arabic text with
          // whatever translations are already cached instead of failing.
          if (!arabicCached) throw error;
          return {
            data: arabicCached as unknown as SurahData,
            translations: cachedTranslations.map(c => ({ id: c.id, data: c.data as unknown as SurahData })),
            translation: cachedTranslations[0]?.data as unknown as SurahData || null,
          };
        }
      } finally {
        clearTimeout(timeout);
      }
    },
  });

  // Build per-ayah multi-translation map
  const _translationsRaw = data?.translations;
  const multiTransMap = (() => {
    const map = new Map<number, { id: string; text: string; language: string; author: string }[]>();
    if (_translationsRaw) {
      for (const t of _translationsRaw) {
        const opt = translationOptions.find(o => o.id === t.id);
        const lang = opt?.language || t.id.split('.')[0];
        const author = opt?.author || '';
        for (const ayah of t.data.ayahs) {
          const existing = map.get(ayah.numberInSurah) || [];
          existing.push({ id: t.id, text: ayah.text, language: lang, author });
          map.set(ayah.numberInSurah, existing);
        }
      }
    }
    return map;
  })();

  useEffect(() => {
    if (data?.data) setCurrentSurahData(data.data);
    if (data?.translation) setTranslationData(data.translation);
  }, [data, setCurrentSurahData, setTranslationData]);

  useEffect(() => {
    if (currentSurah) setLastRead(currentSurah, 1);
    lastScrollTop.current = 0;
    // Defer to avoid synchronous setState in effect (lint rule)
    const id = requestAnimationFrame(() => setHeaderVisible(true));
    return () => cancelAnimationFrame(id);
  }, [currentSurah, setLastRead]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let ticking = false;
    const handleScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const st = el.scrollTop;
        setShowScrollTop(st > 400);
        // Hide header on scroll down, show on scroll up, always show at top
        const delta = st - lastScrollTop.current;
        if (Math.abs(delta) > 5) {
          if (st < 10) {
            setHeaderVisible(true);
          } else if (delta > 0) {
            setHeaderVisible(false);
          } else {
            setHeaderVisible(true);
          }
          lastScrollTop.current = st;
        }
        ticking = false;
      });
    };
    el.addEventListener('scroll', handleScroll, { passive: true });
    return () => el.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-scroll to playing ayah (container-relative to avoid scrolling the whole page)
  useEffect(() => {
    if (currentPlayingAyah && settings.autoScroll) {
      const el = document.getElementById(`ayah-${currentPlayingAyah}`);
      const container = containerRef.current;
      if (el && container) {
        const elRect = el.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const offset = elRect.top - containerRect.top + container.scrollTop - (container.clientHeight / 2) + (elRect.height / 2);
        container.scrollTo({ top: offset, behavior: 'smooth' });
      }
    }
  }, [currentPlayingAyah, settings.autoScroll]);

  // Close all overlays when parent requests (e.g. tab switch)
  useEffect(() => {
    const handler = () => {
      setShowTajweedLegend(false);
      setShowInfo(false);
      setTafsirAyah(null);
      setShareAyah(null);
      setShowJumpDialog(false);
    };
    document.addEventListener('closeQuranOverlays', handler);
    return () => document.removeEventListener('closeQuranOverlays', handler);
  }, []);

  // Listen for openSurahInfo event from DevToolsMenu
  useEffect(() => {
    const handler = () => setShowInfo(true);
    document.addEventListener('openSurahInfo', handler);
    return () => document.removeEventListener('openSurahInfo', handler);
  }, []);

  const scrollToTop = useCallback(() => containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' }), []);
  const goNext = useCallback(() => { if (currentSurah < 114) setCurrentSurah(currentSurah + 1); }, [currentSurah, setCurrentSurah]);
  const goPrev = useCallback(() => { if (currentSurah > 1) setCurrentSurah(currentSurah - 1); }, [currentSurah, setCurrentSurah]);

  // Swipe navigation between surahs
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      touchStartRef.current = e.touches[0].clientX;
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (touchStartRef.current === null) return;
      const diff = e.changedTouches[0].clientX - touchStartRef.current;
      touchStartRef.current = null;

      // Only trigger if at top/bottom of scroll (indicates intentional swipe)
      const isAtTop = el.scrollTop <= 10;
      const isAtBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 10;

      if (Math.abs(diff) > 80) {
        if (diff > 0 && isAtTop && currentSurah > 1) {
          // Swipe right at top -> previous surah
          goPrev();
        } else if (diff < 0 && isAtBottom && currentSurah < 114) {
          // Swipe left at bottom -> next surah
          goNext();
        }
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchend', handleTouchEnd);
    };
  }, [currentSurah, goNext, goPrev]);

  const toggleBookmark = (ayahNum: number) => {
    markVerseRead(currentSurah, ayahNum);
    markTodayRead();
    const existing = bookmarks.find(
      b => b.surahNumber === currentSurah && b.ayahNumber === ayahNum
    );
    if (existing) {
      removeBookmark(existing.id!);
      toast(t('quran.toastBookmarkRemoved'));
    } else {
      addBookmark({
        id: `bookmark-${currentSurah}-${ayahNum}-${Date.now()}`,
        surahNumber: currentSurah,
        ayahNumber: ayahNum,
        createdAt: new Date().toISOString(),
      });
      toast(t('quran.toastVerseBookmarked'));
    }
  };

  const copyVerse = (ayah: EditionVerse, translation?: { text: string }) => {
    const surahName = surahInfo?.englishName || '';
    const text = `${ayah.text}\n\n${translation ? translation.text + '\n\n' : ''}${surahName} ${ayah.numberInSurah}:${toArabicNumerals(ayah.numberInSurah)}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopiedAyah(ayah.numberInSurah);
      toast(t('quran.toastVerseCopied'));
      setTimeout(() => setCopiedAyah(null), 2000);
    }).catch(() => {
      toast.error('Failed to copy');
    });
  };

  const shareVerse = (ayah: EditionVerse) => {
    const surahName = surahInfo?.englishName || '';
    const text = `${ayah.text} — ${surahName} ${ayah.numberInSurah}:${toArabicNumerals(ayah.numberInSurah)}`;
    if (navigator.share) {
      navigator.share({ title: `Quran - ${surahName}`, text });
    } else {
      copyVerse(ayah);
    }
  };

  // Trigger audio playback via store — AudioPlayer component handles the actual audio
  const handlePlayAyah = useCallback((ayahNumber: number) => {
    markVerseRead(currentSurah, ayahNumber);
    markTodayRead();
    setCurrentPlayingAyah(ayahNumber);
    setIsPlaying(true);
  }, [currentSurah, setCurrentPlayingAyah, setIsPlaying, markVerseRead, markTodayRead]);

  // Word-by-word data query
  const { data: wordByWordData } = useQuery({
    queryKey: ['wordbyword', currentSurah, settings.selectedWordByWordLang],
    queryFn: async () => {
      const res = await fetch(`/api/quran/wordbyword/${currentSurah}?lang=${settings.selectedWordByWordLang || 'en.word'}`);
      if (!res.ok) return null;
      return res.json();
    },
    enabled: settings.showWordByWord,
  });

  interface WordData {
    number: number;
    text: string;
    translation?: string;
    transliteration?: string;
  }

  const wordMap = useMemo(() => {
    const map = new Map<number, WordData[]>();
    if (wordByWordData?.data?.ayahs) {
      for (const ayah of wordByWordData.data.ayahs) {
        const words: WordData[] = [];
        // The word-by-word edition returns text with word separators
        if (typeof ayah.text === 'string') {
          const parts = ayah.text.split(/\s+/).filter(Boolean);
          for (let i = 0; i < parts.length; i++) {
            words.push({ number: i, text: parts[i] });
          }
        }
        map.set(ayah.numberInSurah, words);
      }
    }
    return map;
  }, [wordByWordData]);

  // Tajweed data query
  const { data: tajweedRaw, isLoading: tajweedLoading } = useQuery({
    queryKey: ['tajweed', currentSurah],
    queryFn: async () => {
      const res = await fetch(`/api/quran/tajweed/${currentSurah}`);
      if (!res.ok) throw new Error('Failed to fetch tajweed data');
      const json = await res.json();
      return json.data as SurahData;
    },
    enabled: settings.showTajweed,
  });

  const tajweedAyahMap = useMemo(() => {
    const map = new Map<number, string>();
    if (tajweedRaw?.ayahs) {
      for (const ayah of tajweedRaw.ayahs) {
        map.set(ayah.numberInSurah, ayah.text);
      }
    }
    return map;
  }, [tajweedRaw]);

  const arabicAyahs = data?.data?.ayahs || [];
  const currentJuz = surahInfo ? getJuzForVerse(surahInfo.number, 1) : null;

  const juzBoundaries = useMemo(() => {
    const boundaries: Set<number> = new Set();
    let prevJuz: number | null = null;
    for (const ayah of arabicAyahs) {
      const juzNum = getJuzForVerse(currentSurah, ayah.numberInSurah);
      if (prevJuz === null || juzNum !== prevJuz) {
        boundaries.add(ayah.numberInSurah);
      }
      prevJuz = juzNum;
    }
    return boundaries;
  }, [arabicAyahs, currentSurah]);

  // Hizb quarter boundaries (every ~10 verses, aligned to quarter positions)
  const hizbBoundaries = useMemo(() => {
    const boundaries: Set<number> = new Set();
    let prevHizb: number | null = null;
    for (const ayah of arabicAyahs) {
      const hq = ayah.hizbQuarter;
      // Show marker at the start of each new Hizb quarter
      if (hq % 4 === 1 && (prevHizb === null || hq !== prevHizb)) {
        boundaries.add(ayah.numberInSurah);
      }
      prevHizb = hq;
    }
    return boundaries;
  }, [arabicAyahs]);

  // Per-surah progress
  const readCount = useMemo(() => {
    return arabicAyahs.filter(a => isVerseRead(currentSurah, a.numberInSurah)).length;
  }, [arabicAyahs, currentSurah, isVerseRead]);
  const totalCount = arabicAyahs.length;
  const progressPct = totalCount > 0 ? Math.round((readCount / totalCount) * 100) : 0;
  const unreadCount = totalCount - readCount;
  const markAllRead = useCallback(() => {
    for (const ayah of arabicAyahs) {
      markVerseRead(currentSurah, ayah.numberInSurah);
    }
    markTodayRead();
  }, [arabicAyahs, currentSurah, markVerseRead, markTodayRead]);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header — hides on scroll down, reappears on scroll up */}
      <motion.div
        animate={{ height: headerVisible ? 'auto' : 0 }}
        transition={{ type: 'tween', duration: 0.25, ease: 'easeInOut' }}
        style={{ overflow: 'hidden' }}
        className="relative z-20"
      >
      <div className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-6 pb-6 text-white rounded-b-3xl relative overflow-hidden">
        {/* Subtle Islamic geometric pattern overlay */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />
        {/* Gradient depth overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none z-[1]" />
        <div className="max-w-3xl lg:max-w-5xl mx-auto relative z-10">
          <div className="flex items-center justify-between mb-4">
            <Button
              variant="ghost"
              size="sm"
              className="text-white/80 hover:text-white hover:bg-white/10"
              onClick={() => {
                setCurrentView('surah-list');
                setSidebarOpen(false);
              }}
            >
              <ChevronLeft className="h-5 w-5 mr-1" />
              <span className="text-sm">Surahs</span>
            </Button>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                onClick={goPrev}
                disabled={currentSurah <= 1}
                aria-label={t('a11y.previousSurah')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <button
                type="button"
                className="text-xs text-white/60 px-2 cursor-pointer hover:text-white/90 transition-colors"
                onClick={() => setShowJumpDialog(true)}
                aria-label={t('a11y.jumpToSurah')}
              >{currentSurah}/114</button>
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                onClick={goNext}
                disabled={currentSurah >= 114}
                aria-label={t('a11y.nextSurah')}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                    onClick={() => setShowTranslationPicker(true)}
                    aria-label={t('quran.translations')}
                  >
                    <Languages className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Translations</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                    onClick={() => useDevToolsStore.getState().open()}
                    aria-label={t('a11y.pageSettings')}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Page Settings</TooltipContent>
              </Tooltip>
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8 ml-0.5"
                onClick={() => setShowInfo(true)}
                aria-label={t('a11y.surahInfo')}
              >
                <Info className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-0.5 w-full bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-400 rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          {surahInfo && (
            <div className="text-center cursor-pointer mt-3" onClick={() => setShowInfo(true)}>
              {/* Stylish badges row */}
              <div className="inline-flex items-center gap-2 mb-3">
                <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/15 text-white/90 border border-white/10 rounded-full px-2.5 py-0.5 backdrop-blur-sm">
                  {surahInfo.revelationType === 'Meccan' ? '☁️' : '🕌'} {surahInfo.revelationType}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/15 text-white/90 border border-white/10 rounded-full px-2.5 py-0.5 backdrop-blur-sm">
                  📜 {surahInfo.numberOfAyahs} Ayahs
                </span>
                {currentJuz && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-white/15 text-white/90 border border-white/10 rounded-full px-2.5 py-0.5 backdrop-blur-sm">
                    📖 Juz {currentJuz}
                  </span>
                )}
                {unreadCount > 0 && (
                  <span
                    className="text-[10px] font-medium bg-cyan-400/20 text-cyan-200 border border-cyan-400/20 rounded-full px-2.5 py-0.5 cursor-pointer hover:bg-cyan-400/30 transition-colors"
                    onClick={(e) => { e.stopPropagation(); markAllRead(); toast(t('quran.toastAllMarkedRead')); }}
                  >
                    ✓ Mark all read
                  </span>
                )}
              </div>
              {/* Ornate Arabic name with decorative frame */}
              <div className="inline-block relative px-8 py-2 rounded-2xl border border-white/15 bg-white/5 backdrop-blur-sm">
                <div className="absolute inset-0 rounded-2xl" style={{
                  background: 'linear-gradient(135deg, rgba(255,255,255,0.08) 0%, transparent 50%, rgba(255,255,255,0.05) 100%)'
                }} />
                <h1 className="text-3xl sm:text-4xl font-bold font-arabic relative z-10" dir="rtl">{surahInfo.name}</h1>
              </div>
              <p className="text-white text-base sm:text-lg font-semibold mt-2.5 tracking-wide">{surahInfo.englishName}</p>
              <p className="text-cyan-200/80 text-sm mt-0.5">{surahInfo.englishNameTranslation} · Tap for details</p>
            </div>
          )}
        </div>
      </div>
      </motion.div>

      {/* Verse Content */}
      <div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto relative pb-24">
        {/* ═══════════ CLASSIC MUSHAF MODE ═══════════ */}
        {settings.readingMode === 'classic' ? (
          <div className="max-w-full sm:max-w-2xl lg:max-w-3xl mx-auto px-0 sm:px-6 py-0 sm:py-8 classic-mobile-edge">
            {isLoading ? (
              <div className="space-y-8">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full rounded" />
                ))}
              </div>
            ) : error ? (
              <div className="text-center py-16 text-muted-foreground">
                <BookOpen className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm mb-1">Failed to load surah.</p>
                <p className="text-xs text-muted-foreground/60 mb-3">Check your connection and try again</p>
                <Button variant="outline" size="sm" onClick={() => refetch()}>
                  <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Retry
                </Button>
              </div>
            ) : (
              <div
                className="classic-mushaf-page rounded-none sm:rounded-2xl px-5 sm:px-10 pt-6 pb-24 sm:py-12"
                dir="rtl"
              >
                {/* Bismillah — centered at start of surah (not for At-Tawbah) */}
                {surahInfo && surahInfo.number !== 9 && arabicAyahs.length > 0 && (
                  <p
                    id={surahInfo.number === 1 ? 'ayah-1' : undefined}
                    className="font-arabic text-foreground/90 text-center mb-10 classic-bismillah"
                    style={{ fontSize: `${settings.arabicFontSize + 4}px`, lineHeight: '2.4' }}
                  >
                    {surahInfo.number === 1
                      ? arabicAyahs[0].text
                      : 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ'
                    }
                    {/* Only show verse number for Surah 1 (where bismillah IS ayah 1) */}
                    {surahInfo.number === 1 && (
                      <span className="inline-flex items-center justify-center mx-2 align-middle font-sans not-font-arabic">
                        <span className="classic-ayah-num">{toArabicNumerals(1)}</span>
                      </span>
                    )}
                  </p>
                )}

                {/* Continuous flowing Arabic text — skip ayah 1 for surah 1 (already shown as bismillah above) */}
                {arabicAyahs.map((ayah, idx) => {
                  // For surah 1, ayah 1 is already rendered as the bismillah above
                  if (surahInfo?.number === 1 && idx === 0) return null;
                  const isSajdah = ayah.sajda && typeof ayah.sajda === 'object';

                  // For non-Fatihah, non-Tawbah surahs, the API includes bismillah
                  // in the first ayah text. Strip it since we show it separately above.
                  const isFirstAyah = idx === 0;
                  const needsBismillahStrip = surahInfo && surahInfo.number !== 1 && surahInfo.number !== 9 && isFirstAyah;
                  let displayText = ayah.text;
                  if (needsBismillahStrip) {
                    // Normalize to handle differing combining mark orders (Shadda/Fatha)
                    const normalized = displayText.normalize('NFC');
                    const bismillahPrefix = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ';
                    if (normalized.startsWith(bismillahPrefix)) {
                      displayText = normalized.substring(bismillahPrefix.length).trim();
                    }
                  }

                  return (
                    <span key={ayah.number} id={`ayah-${ayah.numberInSurah}`}>
                      {/* Verse grouping ornament every 10 ayahs */}
                      {ayah.numberInSurah > 1 && ayah.numberInSurah % 10 === 0 && (
                        <span className="block text-center my-6 text-amber-400/40 dark:text-amber-500/30 text-lg">✦</span>
                      )}
                      <span
                        className="font-arabic text-foreground/90 cursor-pointer hover:text-amber-800 dark:hover:text-amber-200 transition-colors"
                        style={{ fontSize: `${settings.arabicFontSize}px`, lineHeight: '2.6' }}
                      >
                        {displayText}
                      </span>
                      {/* Inline verse number in ornate circle */}
                      <span className="inline-flex items-center justify-center mx-1.5 align-middle font-sans not-font-arabic">
                        <span className="classic-ayah-num">
                          {toArabicNumerals(ayah.numberInSurah)}
                        </span>
                      </span>
                      {isSajdah && (
                        <span className="inline-block text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 px-1.5 py-0.5 rounded-full mr-1 align-middle font-sans not-font-arabic">
                          ﴿ سجدة ﴾
                        </span>
                      )}
                    </span>
                  );
                })}

                {/* End of surah ornament */}
                <div className="flex justify-center pt-8 mt-6 sm:pt-10 sm:mt-8" dir="ltr">
                  <div className="flex items-center gap-4 w-full max-w-xs">
                    <div className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-400/40 dark:to-amber-600/30" />
                    <svg className="w-12 h-12 flex-shrink-0" viewBox="0 0 48 48" fill="none">
                      <path d="M24 4L42 14V34L24 44L6 34V14Z" stroke="currentColor" strokeWidth="1" className="text-amber-500/50 dark:text-amber-600/40" />
                      <path d="M24 12L34 18V30L24 36L14 30V18Z" stroke="currentColor" strokeWidth="0.5" className="text-amber-500/30 dark:text-amber-600/20" />
                    </svg>
                    <div className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-400/40 dark:to-amber-600/30" />
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ═══════════ STANDARD MODES (mushaf / translation / both) ═══════════ */
          <div className="max-w-3xl lg:max-w-5xl mx-auto px-3 sm:px-4 py-6 mushaf-bg-warm rounded-2xl">
          {/* Bismillah */}
          {surahInfo && surahInfo.number !== 1 && surahInfo.number !== 9 && (
            <div className="text-center mb-8 mt-2">
              <div className="bismillah-ornate bismillah-frame inline-block relative">
                <div className="px-8 py-3 relative z-10">
                  <p
                    className="text-2xl sm:text-3xl text-foreground/90 font-arabic"
                    dir="rtl"
                  >
                    بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Surah 1 special bismillah */}
          {surahInfo?.number === 1 && arabicAyahs.length > 1 && (
            <div className="text-center mb-6">
              <div className="inline-block relative px-6">
                <div className="absolute inset-x-2 top-1/2 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />
                <p className="text-2xl sm:text-3xl text-foreground/90 font-arabic py-3 relative z-10" dir="rtl">
                  {arabicAyahs[0].text}
                </p>
              </div>
            </div>
          )}

          {isLoading || (settings.showTajweed && tajweedLoading) ? (
            <div className="space-y-6">
              {/* Bismillah skeleton */}
              <div className="flex justify-center mb-8">
                <Skeleton className="h-10 w-56 rounded-lg" />
              </div>
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="space-y-3">
                  <Skeleton className="h-8 w-full max-w-[90%] mx-auto" />
                  <Skeleton className="h-4 w-[85%]" />
                  <Separator className="my-2" />
                </div>
              ))}
              {/* End ornament skeleton */}
              <div className="flex justify-center pt-4">
                <Skeleton className="h-14 w-14 rounded-full" />
              </div>
            </div>
          ) : error ? (
            <div className="text-center py-16 text-muted-foreground">
              <BookOpen className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="text-sm mb-1">Failed to load surah.</p>
              <p className="text-xs text-muted-foreground/60 mb-3">Check your connection and try again</p>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Retry
              </Button>
            </div>
          ) : (
            <div className="space-y-0.5">
              {arabicAyahs.map((ayah, idx) => {
                if (surahInfo?.number === 1 && idx === 0) return null;

                const ayahTranslations = multiTransMap.get(ayah.numberInSurah) || [];
                const isBookmarkedVerse = isBookmarked(currentSurah, ayah.numberInSurah);
                const isPlayingVerse = currentPlayingAyah === ayah.numberInSurah;
                const isSajdah = ayah.sajda && typeof ayah.sajda === 'object';
                const juzNum = getJuzForVerse(currentSurah, ayah.numberInSurah);
                const showJuzHeader = juzBoundaries.has(ayah.numberInSurah);
                const isCopied = copiedAyah === ayah.numberInSurah;
                const isRead = isVerseRead(currentSurah, ayah.numberInSurah);

                return (
                  <div key={ayah.number}>
                    {showJuzHeader && (
                      <div className="flex items-center gap-3 my-6 first:mt-0">
                        <Separator className="flex-1" />
                        <Badge variant="outline" className="text-[10px] border-emerald-300/50 dark:border-emerald-700/50 text-emerald-600 dark:text-emerald-400 flex-shrink-0 bg-emerald-50/50 dark:bg-emerald-950/20">
                          Juz {juzNum}
                        </Badge>
                        <Separator className="flex-1" />
                      </div>
                    )}
                    {hizbBoundaries.has(ayah.numberInSurah) && !showJuzHeader && (
                      <div className="flex items-center justify-center my-4">
                        <span className="hizb-marker">{ayah.hizbQuarter <= 4 ? '٠' : '٠'}</span>
                      </div>
                    )}

                    {ayah.numberInSurah > 1 && ayah.numberInSurah % 10 === 0 && (
                      <div className="verse-ornament" key={`ornament-${ayah.numberInSurah}`}>
                        <span className="text-emerald-400/60 text-xs">✦</span>
                      </div>
                    )}

                    <div
                      id={`ayah-${ayah.numberInSurah}`}
                      className={`group relative rounded-xl px-3 sm:px-4 py-3 sm:py-4 transition-all duration-200 verse-card-enhanced card-lift ${
                        isPlayingVerse
                          ? 'verse-card-playing bg-emerald-50 dark:bg-emerald-950/40 ring-1 ring-emerald-200 dark:ring-emerald-800/40'
                          : isRead
                            ? 'bg-emerald-50/30 dark:bg-emerald-950/20 hover:bg-muted/40'
                            : 'hover:bg-muted/40'
                      }`}
                    >
                      {/* Verse number badge */}
                      <div className="absolute top-3 right-3 verse-num-circle">
                        {ayah.numberInSurah}
                      </div>
                      {/* Arabic Text */}
                      <div className="text-right" dir="rtl">
                        <p
                          className={`font-arabic leading-[2.4] text-foreground/90 mb-1 pr-9 ${isPlayingVerse ? 'text-emerald-900 dark:text-emerald-100' : ''}`}
                          style={{ fontSize: `${settings.arabicFontSize}px` }}
                        >
                          {settings.showTajweed && tajweedAyahMap.has(ayah.numberInSurah)
                            ? parseTajweedHTML(tajweedAyahMap.get(ayah.numberInSurah)!).map((span, si) => (
                                <span
                                  key={si}
                                  style={{ color: getTajweedColor(span.ruleId) }}
                                >
                                  {span.text}
                                </span>
                              ))
                            : ayah.text}
                          <span className="verse-end-marker"> ﴿</span>
                          {isSajdah && (
                            <span className="inline-block text-[10px] text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/30 px-1.5 py-0.5 rounded-full mr-1 align-middle font-sans">
                              Sajdah
                            </span>
                          )}
                        </p>
                      </div>

                      {/* Multi-Translation Blocks */}
                      {settings.readingMode !== 'mushaf' && settings.showTranslations && !settings.showWordByWord && ayahTranslations.length > 0 && (
                        <div className="mt-2 space-y-1.5">
                          {ayahTranslations.map((tr, ti) => {
                            const isRtl = tr.language === 'Urdu';
                            const flag = getLangFlag(tr.language);
                            const borderColor = ti === 0
                              ? 'border-s-blue-400 dark:border-s-blue-500'
                              : ti === 1
                                ? 'border-s-emerald-400 dark:border-s-emerald-500'
                                : ti === 2
                                  ? 'border-s-amber-400 dark:border-s-amber-500'
                                  : ti === 3
                                    ? 'border-s-purple-400 dark:border-s-purple-500'
                                    : 'border-s-rose-400 dark:border-s-rose-500';
                            return (
                              <div
                                key={tr.id}
                                className={`border-s-2 ${borderColor} ps-3 py-0.5 rounded-e-lg`}
                              >
                                <div className="flex items-center gap-1.5 mb-0.5">
                                  <span className="text-xs">{flag}</span>
                                  <span className="text-[10px] font-medium text-neutral-500 dark:text-neutral-500 uppercase tracking-wide">{tr.language}</span>
                                  {tr.author && (
                                    <span className="text-[10px] text-neutral-400 dark:text-neutral-600">· {tr.author}</span>
                                  )}
                                </div>
                                <p
                                  className={`text-neutral-700 dark:text-neutral-400 leading-relaxed ${isRtl ? 'text-right' : 'ltr'}`}
                                  dir={isRtl ? 'rtl' : 'ltr'}
                                  style={{ fontSize: `${settings.translationFontSize}px` }}
                                >
                                  {tr.text}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Word-by-word display */}
                      {settings.showWordByWord && wordMap.has(ayah.numberInSurah) && (
                        <div className="word-by-word mt-2 flex-wrap justify-end gap-x-1 gap-y-2" dir="rtl">
                          {(wordMap.get(ayah.numberInSurah) || []).map((w, wi) => (
                            <span key={wi} className="inline-flex flex-col items-center px-1.5 py-1 rounded-md hover:bg-muted/60 transition-colors min-w-[3rem]">
                              <span
                                className="font-arabic text-foreground/90"
                                style={{ fontSize: `${Math.max(settings.arabicFontSize - 8, 16)}px` }}
                              >{w.text}</span>
                              <span className="text-[10px] text-neutral-600 dark:text-neutral-500 leading-tight">{w.translation || ''}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Actions bar */}
                      <div className="flex items-center gap-0.5 mt-1.5 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 transition-all duration-200 sm:group-hover:translate-x-0.5">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => toggleBookmark(ayah.numberInSurah)}
                              aria-label={
                                isBookmarkedVerse
                                  ? t('quran.removeBookmark')
                                  : t('quran.bookmark')
                              }
                            >
                              {isBookmarkedVerse ? (
                                <BookmarkCheck className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Bookmark className="h-3.5 w-3.5 text-muted-foreground" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{isBookmarkedVerse ? 'Remove bookmark' : 'Bookmark'}</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className={`h-7 w-7 ${isPlayingVerse ? 'text-emerald-600' : 'text-muted-foreground'}`}
                              onClick={() => handlePlayAyah(ayah.numberInSurah)}
                              aria-label={t('quran.play')}
                            >
                              <Play className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Play</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground"
                              onClick={() => copyVerse(ayah, ayahTranslations[0])}
                              aria-label={t('quran.copy')}
                            >
                              {isCopied ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{isCopied ? 'Copied!' : 'Copy verse'}</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground"
                              onClick={() => setTafsirAyah(ayah.numberInSurah)}
                              aria-label={t('quran.tafsir')}
                            >
                              <BookText className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Tafsir</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground"
                              onClick={() => {
                                setShareAyah({
                                  surah: currentSurah,
                                  ayah: ayah.numberInSurah,
                                  arabic: ayah.text,
                                  translation: ayahTranslations[0]?.text,
                                });
                              }}
                              aria-label={t('quran.share')}
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>Share</TooltipContent>
                        </Tooltip>

                        {settings.showTajweed && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 text-muted-foreground"
                                onClick={() => setShowTajweedLegend(true)}
                                aria-label={t('quran.tajweed')}
                              >
                                <Palette className="h-3.5 w-3.5 text-emerald-600" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Tajweed Legend</TooltipContent>
                          </Tooltip>
                        )}

                        <span className="text-[10px] text-muted-foreground/40 ml-auto">
                          {ayah.number}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
              
              {/* End of surah indicator */}
              <div className="ornamental-divider py-10 mt-6">
                <div className="h-px flex-1 bg-gradient-to-r from-transparent to-emerald-300/50 dark:to-emerald-700/40" />
                <div className="mx-4 relative">
                  <svg className="w-14 h-14" viewBox="0 0 56 56" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M28 4L50 16V40L28 52L6 40V16Z" stroke="currentColor" strokeWidth="1" className="text-emerald-400/50 dark:text-emerald-600/40" fill="none" />
                    <path d="M28 10L44 19V37L28 46L12 37V19Z" stroke="currentColor" strokeWidth="0.5" className="text-emerald-400/30 dark:text-emerald-600/20" fill="currentColor" fillOpacity="0.03" />
                    <path d="M28 20L34 28L28 36L22 28Z" className="fill-emerald-400/20 dark:fill-emerald-600/20" />
                  </svg>
                </div>
                <div className="h-px flex-1 bg-gradient-to-l from-transparent to-emerald-300/50 dark:to-emerald-700/40" />
              </div>
            </div>
          )}
        </div>
        ) /* end standard modes */}

        {showScrollTop && (
          <Button
            size="icon"
            className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5rem)] end-4 h-10 w-10 rounded-full shadow-lg bg-emerald-600 hover:bg-emerald-700 text-white z-40"
            onClick={scrollToTop}
            aria-label={t('a11y.scrollToTop')}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
        )}
      </div>



      {/* Tafsir Panel */}
      <TafsirPanel
        surahNumber={currentSurah}
        ayahNumber={tafsirAyah ?? 1}
        open={tafsirAyah !== null}
        onOpenChange={(open) => { if (!open) setTafsirAyah(null); }}
      />

      {/* Surah Info Panel */}
      <SurahInfoPanel
        surahNumber={currentSurah}
        open={showInfo}
        onOpenChange={setShowInfo}
      />

      {/* Tajweed Legend — only rendered when explicitly opened */}
      <AnimatePresence>
        {showTajweedLegend && (
          <TajweedLegend open={showTajweedLegend} onClose={() => setShowTajweedLegend(false)} />
        )}
      </AnimatePresence>

      {/* Share Sheet */}
      <ShareSheet
        open={shareAyah !== null}
        onOpenChange={(open) => { if (!open) setShareAyah(null); }}
        surahNumber={shareAyah?.surah ?? 1}
        ayahNumber={shareAyah?.ayah ?? 1}
        arabicText={shareAyah?.arabic ?? ''}
        translationText={shareAyah?.translation}
      />

      {/* Translation Picker Dialog */}
      <Dialog open={showTranslationPicker} onOpenChange={setShowTranslationPicker}>
        <DialogContent className="sm:max-w-md max-h-[80dvh]">
          <DialogHeader>
            <DialogTitle>Translations</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2 max-h-96 overflow-y-auto">
            {translationOptions.map((opt) => {
              const isActive = translationIds.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  onClick={() => {
                    if (isActive && translationIds.length <= 1) return; // Keep at least 1
                    const next = isActive
                      ? translationIds.filter(id => id !== opt.id)
                      : translationIds.length < 5
                        ? [...translationIds, opt.id]
                        : translationIds;
                    updateSettings({ selectedTranslations: next });
                  }}
                  className={`w-full flex items-center gap-3 p-3 rounded-lg text-start transition-colors ${
                    isActive
                      ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800'
                      : 'hover:bg-muted/50 border border-transparent'
                  }`}
                >
                  <span className="text-lg">{getLangFlag(opt.language)}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{opt.name}</p>
                    <p className="text-[11px] text-muted-foreground">{opt.language}{opt.author ? ` · ${opt.author}` : ''}</p>
                  </div>
                  {isActive && <Check className="h-4 w-4 text-emerald-600 shrink-0" />}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>

      {/* Quick Jump Dialog */}
      <Dialog open={showJumpDialog} onOpenChange={setShowJumpDialog}>
        <DialogContent className="sm:max-w-md max-h-[80dvh]">
          <DialogHeader>
            <DialogTitle>Jump to Surah</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-5 gap-1.5 py-2 max-h-96 overflow-y-auto px-1">
            {surahs.map((s) => {
              const isCurrent = s.number === currentSurah;
              return (
                <button
                  key={s.number}
                  className={`flex flex-col items-center gap-0.5 p-1.5 rounded-lg text-center transition-colors ${
                    isCurrent
                      ? 'bg-emerald-600 text-white'
                      : 'hover:bg-muted/80 text-foreground/80'
                  }`}
                  onClick={() => {
                    setCurrentSurahData(null);
                    setTranslationData(null);
                    setCurrentSurah(s.number);
                    setShowJumpDialog(false);
                  }}
                >
                  <span className="text-[10px] font-bold">{s.number}</span>
                  <span className="text-[9px] font-arabic leading-tight truncate w-full" dir="rtl">{s.name}</span>
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}