'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, BookOpen, X, Info, Globe, Hash, AlertCircle } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { CardButton } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import { searchSurahs, splitHighlight } from '@/lib/quran-search';

interface SurahNameMatch {
  surahNumber: number;
  englishName: string;
  englishNameTranslation: string;
  arabicName: string;
  ayahs: number;
  revelationType: 'Meccan' | 'Medinan';
}

const QUICK_SEARCH_DATA = [
  { query: 'mercy', icon: '💙', key: 'quickMercy' as const },
  { query: 'patience', icon: '⏳', key: 'quickPatience' as const },
  { query: 'paradise', icon: '🌟', key: 'quickParadise' as const },
  { query: 'prayer', icon: '🤲', key: 'quickPrayer' as const },
  { query: 'guidance', icon: '✨', key: 'quickGuidance' as const },
  { query: 'knowledge', icon: '📖', key: 'quickKnowledge' as const },
];

export default function SearchView() {
  const t = useT();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchLang, setSearchLang] = useState<'en' | 'ar'>('en');
  const inputRef = useRef<HTMLInputElement>(null);
  const { setCurrentSurah, setCurrentView, setSidebarOpen, setPendingScrollAyah } = useQuranStore();

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 350);
    return () => clearTimeout(timer);
  }, [query]);

  // Surah name matches — always available, no API needed
  const surahMatches = useMemo<SurahNameMatch[]>(() => {
    if (debouncedQuery.trim().length < 2) return [];
    return searchSurahs(debouncedQuery).map(s => ({
        surahNumber: s.number,
        englishName: s.englishName,
        englishNameTranslation: s.englishNameTranslation,
        arabicName: s.name,
        ayahs: s.numberOfAyahs,
        revelationType: s.revelationType,
      }));
  }, [debouncedQuery]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['search', debouncedQuery, searchLang],
    queryFn: async () => {
      if (!debouncedQuery.trim()) return null;
      const res = await fetch(
        `/api/quran/search?q=${encodeURIComponent(debouncedQuery)}&lang=${searchLang}&size=50`
      );
      // An upstream outage/rate limit is not "no results" — surface it.
      if (!res.ok) throw new Error(`Search failed (${res.status})`);
      return res.json();
    },
    enabled: debouncedQuery.trim().length >= 2,
    retry: false,
    staleTime: 1000 * 60 * 5, // 5 min
  });

  const matches = data?.data?.matches || [];
  const count = data?.data?.count || 0;

  // Determine display state
  const showApiResults = !isError && matches.length > 0;
  const showSurahFallback = !isLoading && !isError && !showApiResults && surahMatches.length > 0 && debouncedQuery.trim().length >= 2;
  const showEmptyState = !isLoading && !isError && !showApiResults && !showSurahFallback && debouncedQuery.trim().length >= 2;

  const handleResultClick = useCallback((surahNum: number, ayahNum?: number) => {
    setCurrentSurah(surahNum);
    setCurrentView('reader');
    setSidebarOpen(false);
    if (ayahNum) {
      setPendingScrollAyah({ surah: surahNum, ayah: ayahNum });
    }
  }, [setCurrentSurah, setCurrentView, setSidebarOpen, setPendingScrollAyah]);

  // Highlight through the shared normalizer: Arabic without harakat (or with
  // ه for ة) and English across hyphens/accents still mark the matched text.
  const highlightText = (text: string, q: string) => {
    if (!q.trim()) return text;
    return splitHighlight(text, q).map((segment, i) =>
      segment.match ? (
        <mark key={i} className="bg-emerald-200 dark:bg-emerald-800/50 text-inherit rounded px-0.5">
          {segment.text}
        </mark>
      ) : (
        segment.text
      )
    );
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
        <div className="max-w-3xl lg:max-w-6xl mx-auto relative z-10">
          <div className="flex items-center gap-3 mb-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold">{t('quran.searchInQuran')}</h1>
              <p className="text-cyan-100 text-sm sm:text-base">{t('quran.searchTheHolyQuran')}</p>
            </div>
            <span className="text-2xl sm:text-3xl font-bold font-arabic text-white/30 ml-auto" dir="rtl">البحث</span>
          </div>

          <div className="relative mt-4">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-cyan-300" />
            <Input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchLang === 'en' ? t('quran.searchPlaceholder') : 'ابحث في القرآن...'}
              className="ps-10 pe-10 bg-white/15 border-white/20 text-white placeholder:text-cyan-200/60 focus:bg-white/20 focus:border-white/40 rounded-xl h-11"
              dir={searchLang === 'ar' ? 'rtl' : 'ltr'}
            />
            {query && (
              <Button
                variant="ghost"
                size="icon"
                className="absolute end-1 top-1/2 -translate-y-1/2 h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
                onClick={() => setQuery('')}
                aria-label={t('quran.clear')}
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>

          {/* Language toggle */}
          <div className="flex gap-2 mt-3">
            <Button
              size="sm"
              variant={searchLang === 'en' ? 'secondary' : 'ghost'}
              className={`text-xs h-7 ${searchLang === 'en' ? 'bg-white/20 text-white hover:bg-white/30' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
              onClick={() => setSearchLang('en')}
            >
              English
            </Button>
            <Button
              size="sm"
              variant={searchLang === 'ar' ? 'secondary' : 'ghost'}
              className={`text-xs h-7 ${searchLang === 'ar' ? 'bg-white/20 text-white hover:bg-white/30' : 'text-white/70 hover:text-white hover:bg-white/10'}`}
              onClick={() => setSearchLang('ar')}
            >
              العربية
            </Button>
          </div>

          {/* Quick Search Tags */}
          <div className="flex gap-1.5 mt-3 overflow-x-auto pb-1 scrollbar-none">
            {QUICK_SEARCH_DATA.map((qs) => (
              <button
                key={qs.query}
                className="flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-full bg-white/10 text-white/80 text-[11px] hover:bg-white/20 transition-colors backdrop-blur-sm border border-white/5"
                onClick={() => setQuery(qs.query)}
              >
                <span>{qs.icon}</span>
                <span>{t(`quran.${qs.key}`)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="max-w-3xl lg:max-w-6xl mx-auto">
          {debouncedQuery.trim().length < 2 ? (
            <div className="text-center py-20 text-muted-foreground">
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center">
                <Search className="h-9 w-9 opacity-30" />
              </div>
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{t('quran.searchInQuran')}</p>
              <p className="text-xs mt-1.5 text-neutral-500 dark:text-neutral-500 max-w-xs mx-auto leading-relaxed">
                {t('quran.searchDescription')}
              </p>
              <div className="flex items-center justify-center gap-3 mt-5 text-[11px] text-neutral-400">
                <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" /> {t('quran.searchEnglish')}</span>
                <span className="text-neutral-300">·</span>
                <span className="flex items-center gap-1"><Globe className="h-3 w-3" /> {t('quran.searchArabic')}</span>
                <span className="text-neutral-300">·</span>
                <span className="flex items-center gap-1"><Hash className="h-3 w-3" /> {t('quran.byNumber')}</span>
              </div>
            </div>
          ) : isLoading ? (
            <div className="space-y-4 mt-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-3 w-20" />
                </div>
              ))}
            </div>
          ) : isError ? (
            <div className="text-center py-20 text-muted-foreground">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-red-50 dark:bg-red-950/20 flex items-center justify-center">
                <AlertCircle className="h-7 w-7 text-red-500/70" />
              </div>
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{t('quran.searchFailed')}</p>
              <p className="text-xs mt-1.5 text-neutral-500 dark:text-neutral-500">
                {t('quran.searchFailedDescription')}
              </p>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => void refetch()}>
                {t('common.retry')}
              </Button>
            </div>
          ) : showApiResults ? (
            <>
              <p className="text-xs text-muted-foreground mb-4">
                {count > 50 ? '50+' : count} {t('quran.resultsFound')}
              </p>
              {surahMatches.length > 0 && (
                <div className="mb-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    {t('quran.surahs')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {surahMatches.map((s) => (
                      <button
                        key={s.surahNumber}
                        type="button"
                        onClick={() => handleResultClick(s.surahNumber)}
                        className="inline-flex items-center gap-2 rounded-xl border border-border/60 bg-card px-3 py-1.5 text-xs hover:border-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 transition-colors"
                      >
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          {s.surahNumber}
                        </span>
                        <span className="font-medium text-foreground">
                          {highlightText(s.englishName, debouncedQuery)}
                        </span>
                        <span className="font-arabic text-muted-foreground" dir="rtl">{s.arabicName}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                {matches.map((match: { number: number; numberInSurah: number; text: string; surah: { number: number; englishName: string; name: string } }) => {
                  const surahInfo = getSurahByNumber(match.surah?.number || match.number);
                  return (
                    <CardButton
                      key={`${match.number}-${match.numberInSurah}`}
                      className="cursor-pointer hover:shadow-md transition-all duration-200 border-border/50 overflow-hidden group"
                      onClick={() => handleResultClick(match.surah?.number || match.number, match.numberInSurah)}
                    >
                      <div className="flex">
                        {/* Left border accent */}
                        <div className="w-1 shrink-0 bg-gradient-to-b from-emerald-400 to-emerald-600 group-hover:from-emerald-500 group-hover:to-emerald-700 transition-colors" />
                        <div className="p-3 sm:p-4 flex-1">
                          <div className="flex items-center gap-2 mb-1.5">
                            <Badge variant="secondary" className="text-[10px] h-5">
                              {surahInfo?.englishName || `${t('quran.surah')} ${match.surah?.number}`}
                            </Badge>
                            {/* Styled verse number circle */}
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 text-[10px] font-bold shrink-0">
                              {match.numberInSurah}
                            </span>
                            {surahInfo && (
                              <span className="text-xs font-arabic text-muted-foreground ml-auto" dir="rtl">
                                {surahInfo.name}
                              </span>
                            )}
                          </div>
                          <p
                            className="text-sm text-foreground/80 leading-relaxed line-clamp-3"
                            dir={searchLang === 'ar' ? 'rtl' : 'ltr'}
                          >
                            {highlightText(match.text, debouncedQuery)}
                          </p>
                        </div>
                      </div>
                    </CardButton>
                  );
                })}
              </div>
            </>
          ) : showSurahFallback ? (
            <>
              {/* Fallback notice */}
              <div className="flex items-center gap-2 mb-4 px-1">
                <Info className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  {t('quran.noVerseResultsOnline')}
                </p>
              </div>
              <p className="text-xs text-muted-foreground mb-3">
                {surahMatches.length} {t('quran.surahsMatched')}
              </p>
              <div className="space-y-2">
                {surahMatches.map((s) => (
                  <CardButton
                    key={s.surahNumber}
                    className="cursor-pointer hover:shadow-md transition-all duration-200 border-border/50 overflow-hidden group"
                    onClick={() => handleResultClick(s.surahNumber)}
                  >
                    <div className="p-3 sm:p-4">
                      <div className="flex items-center gap-3">
                        {/* Hexagonal number badge */}
                        <div className="flex-shrink-0 relative w-11 h-11">
                          <svg viewBox="0 0 48 48" className="w-full h-full">
                            <path
                              d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              className="text-emerald-600/80 dark:text-emerald-500/60"
                            />
                          </svg>
                          <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-foreground">
                            {s.surahNumber}
                          </span>
                        </div>

                        {/* Surah info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-sm font-medium text-foreground">
                              {highlightText(s.englishName, debouncedQuery)}
                            </span>
                            <Badge variant="outline" className="text-[10px] h-4 px-1.5 text-muted-foreground border-border/50 shrink-0">
                              {s.revelationType === 'Meccan' ? t('quran.meccan') : t('quran.medinan')}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground truncate">
                            {highlightText(s.englishNameTranslation || '', debouncedQuery) || s.englishNameTranslation}
                          </p>
                        </div>

                        {/* Arabic name + ayah count */}
                        <div className="text-right shrink-0">
                          <p className="text-sm font-arabic text-foreground/70" dir="rtl">
                            {s.arabicName}
                          </p>
                          <p className="text-[10px] text-muted-foreground mt-0.5">
                            {s.ayahs} {t('quran.verses')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </CardButton>
                ))}
              </div>
            </>
          ) : showEmptyState ? (
            <div className="text-center py-20 text-muted-foreground">
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-amber-50 dark:bg-amber-950/20 flex items-center justify-center">
                <Search className="h-7 w-7 text-amber-500/50" />
              </div>
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{t('quran.noResults')}</p>
              <p className="text-xs mt-1.5 text-neutral-500 dark:text-neutral-500">
                {t('quran.noMatchesFor', { query: debouncedQuery })}
              </p>
            </div>
          ) : null}
        </div>
      </div>
      </div>
    </div>
  );
}