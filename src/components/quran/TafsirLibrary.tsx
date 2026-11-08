'use client';

import { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import {
  BookOpen,
  Search,
  Download,
  Check,
  ChevronLeft,
  Star,
  Globe,
  Library,
  Trash2,
  Filter,
  Loader2,
  Sparkles,
  ChevronRight,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { useQuranStore } from '@/stores/useQuranStore';
import {
  TAFSIR_EDITIONS,
  TAFSIR_CATEGORIES,
  getFeaturedTafsirEditions,
} from '@/data/tafsir-editions';
import type { TafsirEdition } from '@/data/tafsir-editions';

// ── Color Mapping ──────────────────────────────────────────────────────
const colorMap: Record<string, { bg: string; text: string; border: string; light: string; gradient: string }> = {
  emerald: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/30',
    text: 'text-emerald-700 dark:text-emerald-400',
    border: 'border-emerald-200/50 dark:border-emerald-800/40',
    light: 'bg-emerald-100/50 dark:bg-emerald-900/30',
    gradient: 'from-emerald-500 to-teal-600',
  },
  amber: {
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    text: 'text-amber-700 dark:text-amber-400',
    border: 'border-amber-200/50 dark:border-amber-800/40',
    light: 'bg-amber-100/50 dark:bg-amber-900/30',
    gradient: 'from-amber-500 to-orange-600',
  },
  rose: {
    bg: 'bg-rose-50 dark:bg-rose-950/30',
    text: 'text-rose-700 dark:text-rose-400',
    border: 'border-rose-200/50 dark:border-rose-800/40',
    light: 'bg-rose-100/50 dark:bg-rose-900/30',
    gradient: 'from-rose-500 to-pink-600',
  },
  violet: {
    bg: 'bg-violet-50 dark:bg-violet-950/30',
    text: 'text-violet-700 dark:text-violet-400',
    border: 'border-violet-200/50 dark:border-violet-800/40',
    light: 'bg-violet-100/50 dark:bg-violet-900/30',
    gradient: 'from-violet-500 to-purple-600',
  },
  cyan: {
    bg: 'bg-cyan-50 dark:bg-cyan-950/30',
    text: 'text-cyan-700 dark:text-cyan-400',
    border: 'border-cyan-200/50 dark:border-cyan-800/40',
    light: 'bg-cyan-100/50 dark:bg-cyan-900/30',
    gradient: 'from-cyan-500 to-blue-600',
  },
  teal: {
    bg: 'bg-teal-50 dark:bg-teal-950/30',
    text: 'text-teal-700 dark:text-teal-400',
    border: 'border-teal-200/50 dark:border-teal-800/40',
    light: 'bg-teal-100/50 dark:bg-teal-900/30',
    gradient: 'from-teal-500 to-emerald-600',
  },
  orange: {
    bg: 'bg-orange-50 dark:bg-orange-950/30',
    text: 'text-orange-700 dark:text-orange-400',
    border: 'border-orange-200/50 dark:border-orange-800/40',
    light: 'bg-orange-100/50 dark:bg-orange-900/30',
    gradient: 'from-orange-500 to-red-600',
  },
  sky: {
    bg: 'bg-sky-50 dark:bg-sky-950/30',
    text: 'text-sky-700 dark:text-sky-400',
    border: 'border-sky-200/50 dark:border-sky-800/40',
    light: 'bg-sky-100/50 dark:bg-sky-900/30',
    gradient: 'from-sky-500 to-indigo-600',
  },
  fuchsia: {
    bg: 'bg-fuchsia-50 dark:bg-fuchsia-950/30',
    text: 'text-fuchsia-700 dark:text-fuchsia-400',
    border: 'border-fuchsia-200/50 dark:border-fuchsia-800/40',
    light: 'bg-fuchsia-100/50 dark:bg-fuchsia-900/30',
    gradient: 'from-fuchsia-500 to-pink-600',
  },
  lime: {
    bg: 'bg-lime-50 dark:bg-lime-950/30',
    text: 'text-lime-700 dark:text-lime-400',
    border: 'border-lime-200/50 dark:border-lime-800/40',
    light: 'bg-lime-100/50 dark:bg-lime-900/30',
    gradient: 'from-lime-500 to-green-600',
  },
  indigo: {
    bg: 'bg-indigo-50 dark:bg-indigo-950/30',
    text: 'text-indigo-700 dark:text-indigo-400',
    border: 'border-indigo-200/50 dark:border-indigo-800/40',
    light: 'bg-indigo-100/50 dark:bg-indigo-900/30',
    gradient: 'from-indigo-500 to-blue-600',
  },
  red: {
    bg: 'bg-red-50 dark:bg-red-950/30',
    text: 'text-red-700 dark:text-red-400',
    border: 'border-red-200/50 dark:border-red-800/40',
    light: 'bg-red-100/50 dark:bg-red-900/30',
    gradient: 'from-red-500 to-rose-600',
  },
};

function getColorClasses(color: string) {
  return colorMap[color] ?? colorMap.emerald;
}

// ── Filters ────────────────────────────────────────────────────────────
const LANGUAGE_FILTERS = [
  { code: 'all', label: 'All', icon: '' },
  { code: 'ar', label: 'Arabic', icon: '月亮' },
  { code: 'en', label: 'English', icon: '🌐' },
  { code: 'ur', label: 'Urdu', icon: '🌙' },
  { code: 'other', label: 'More', icon: '🌍' },
] as const;

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All' },
  ...TAFSIR_CATEGORIES.map((c) => ({ id: c.id, label: c.label })),
] as const;

// ── Animation Variants ─────────────────────────────────────────────────
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' as const } },
};

// ── Featured Horizontal Card ────────────────────────────────────────────
function FeaturedCard({
  edition,
  isDownloaded,
  isSelected,
  isDownloading,
  onDownload,
  onRemove,
  onSelect,
}: {
  edition: TafsirEdition;
  isDownloaded: boolean;
  isSelected: boolean;
  isDownloading: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onSelect: () => void;
}) {
  const colors = getColorClasses(edition.color);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      whileHover={{ y: -2 }}
      transition={{ duration: 0.2 }}
      className={`flex-shrink-0 w-[175px] sm:w-[200px] rounded-2xl border ${colors.border} overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow`}
    >
      {/* Gradient top stripe */}
      <div className={`h-1.5 bg-gradient-to-r ${colors.gradient}`} />

      <div className="p-3.5">
        {/* Icon + selected star */}
        <div className="flex items-start justify-between mb-2.5">
          <div className={`w-11 h-11 rounded-xl ${colors.bg} flex items-center justify-center`}>
            <span className="text-2xl leading-none">{edition.icon}</span>
          </div>
          {isSelected && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}>
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            </motion.div>
          )}
        </div>

        {/* Name */}
        <h4 className="font-bold text-[13px] text-foreground leading-tight line-clamp-1">
          {edition.name}
        </h4>
        {/* Arabic name */}
        <p className="font-arabic text-right text-xs text-foreground/60 leading-snug mt-0.5 line-clamp-1" dir="rtl">
          {edition.nameAr}
        </p>
        {/* Author */}
        <p className="text-[11px] text-muted-foreground mt-1 line-clamp-1">{edition.author}</p>

        {/* Language badge */}
        <div className="flex items-center gap-1.5 mt-2.5">
          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-[18px] font-medium gap-0.5">
            <Globe className="h-2.5 w-2.5" />
            {edition.languageName}
          </Badge>
          {edition.verseCount < 6236 && (
            <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-[18px] font-medium text-muted-foreground">
              {edition.verseCount.toLocaleString()}v
            </Badge>
          )}
        </div>

        {/* Action button */}
        <div className="mt-3">
          {isDownloaded ? (
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                className={`flex-1 h-7 text-[11px] font-medium ${isSelected ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground hover:text-foreground'} px-2`}
                onClick={onSelect}
              >
                <Check className="h-3 w-3 mr-1" />
                {isSelected ? 'Active' : 'Use'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0 text-muted-foreground hover:text-red-500"
                onClick={onRemove}
              >
                <X className="h-3 w-3" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              className={`w-full h-7 text-[11px] font-medium text-white bg-gradient-to-r ${colors.gradient} hover:opacity-90 shadow-sm`}
              disabled={isDownloading}
              onClick={onDownload}
            >
              {isDownloading ? (
                <Loader2 className="h-3 w-3 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-3 w-3 mr-1.5" />
              )}
              {isDownloading ? 'Loading...' : 'Download'}
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Tafsir Grid Card ────────────────────────────────────────────────────
function TafsirCard({
  edition,
  isDownloaded,
  isSelected,
  isDownloading,
  onDownload,
  onRemove,
  onSelect,
}: {
  edition: TafsirEdition;
  isDownloaded: boolean;
  isSelected: boolean;
  isDownloading: boolean;
  onDownload: () => void;
  onRemove: () => void;
  onSelect: () => void;
}) {
  const colors = getColorClasses(edition.color);
  const categoryInfo = TAFSIR_CATEGORIES.find((c) => c.id === edition.category);

  return (
    <motion.div
      variants={itemVariants}
      whileHover={{ y: -2 }}
      className="rounded-2xl border border-border/50 overflow-hidden bg-card shadow-sm hover:shadow-md transition-all group flex flex-col"
    >
      {/* Gradient top stripe + icon area */}
      <div className={`px-4 pt-4 pb-3 ${colors.bg} relative`}>
        {/* Selected star */}
        {isSelected && (
          <div className="absolute top-3 right-3">
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}>
              <div className="w-6 h-6 rounded-full bg-amber-100 dark:bg-amber-900/50 flex items-center justify-center">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
              </div>
            </motion.div>
          </div>
        )}

        {/* Emoji in circle */}
        <div className="flex justify-center mb-3">
          <div className={`w-14 h-14 rounded-2xl ${colors.light} flex items-center justify-center`}>
            <span className="text-3xl leading-none">{edition.icon}</span>
          </div>
        </div>

        {/* Name */}
        <h4 className="font-bold text-[13px] text-foreground text-center leading-tight line-clamp-1">
          {edition.name}
        </h4>
        {/* Arabic name */}
        <p
          className="font-arabic text-right text-xs text-foreground/60 leading-snug mt-1 line-clamp-1"
          dir="rtl"
        >
          {edition.nameAr}
        </p>
        {/* Author */}
        <p className="text-[11px] text-muted-foreground text-center mt-1 line-clamp-1">
          by {edition.author}
        </p>
      </div>

      {/* Content section */}
      <div className="px-4 py-3 flex-1 flex flex-col">
        {/* Description */}
        <p className="text-[11px] text-muted-foreground leading-relaxed line-clamp-2 mb-2.5 flex-1">
          {edition.description}
        </p>

        {/* Badges row */}
        <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
          <Badge
            variant="secondary"
            className="text-[10px] px-1.5 py-0 h-[18px] font-medium gap-0.5"
          >
            <Globe className="h-2.5 w-2.5" />
            {edition.languageName}
          </Badge>
          {categoryInfo && (
            <Badge
              variant="outline"
              className="text-[10px] px-1.5 py-0 h-[18px] font-medium text-muted-foreground"
            >
              {categoryInfo.icon} {categoryInfo.label}
            </Badge>
          )}
        </div>

        <Separator className="mb-2.5 opacity-30" />

        {/* Action area */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {isDownloaded ? (
              <>
                <div className={`w-5 h-5 rounded-full ${isSelected ? 'bg-emerald-100 dark:bg-emerald-900/50' : 'bg-emerald-50 dark:bg-emerald-950/20'} flex items-center justify-center`}>
                  <Check className={`h-3 w-3 ${isSelected ? 'text-emerald-600 dark:text-emerald-400' : 'text-emerald-500'}`} />
                </div>
                <span className={`text-[11px] font-medium truncate ${isSelected ? 'text-emerald-600 dark:text-emerald-400' : 'text-muted-foreground'}`}>
                  {isSelected ? 'Active' : 'Ready'}
                </span>
              </>
            ) : (
              <span className="text-[11px] text-muted-foreground">
                {edition.verseCount.toLocaleString()} verses
              </span>
            )}
          </div>
          {isDownloaded ? (
            <div className="flex items-center gap-1">
              {!isSelected && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 px-2.5"
                  onClick={onSelect}
                >
                  Use
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="h-7 text-[11px] text-muted-foreground hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 px-2"
                onClick={onRemove}
              >
                <Trash2 className="h-3 w-3 mr-0.5" />
              </Button>
            </div>
          ) : (
            <Button
              size="sm"
              className={`h-7 text-[11px] font-medium text-white bg-gradient-to-r ${colors.gradient} hover:opacity-90 shadow-sm px-3`}
              disabled={isDownloading}
              onClick={onDownload}
            >
              {isDownloading ? (
                <Loader2 className="h-3 w-3 mr-1 animate-spin" />
              ) : (
                <Download className="h-3 w-3 mr-1" />
              )}
              {isDownloading ? '...' : 'Get'}
            </Button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────
export default function TafsirLibrary() {
  const {
    downloadedTafsir,
    selectedTafsir,
    downloadTafsir,
    removeTafsir,
    setSelectedTafsir,
    setCurrentView,
  } = useQuranStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [downloadingIds, setDownloadingIds] = useState<Set<string>>(new Set());
  const [showDownloadedOnly, setShowDownloadedOnly] = useState(false);

  const featuredEditions = useMemo(() => getFeaturedTafsirEditions(), []);
  const totalEditions = TAFSIR_EDITIONS.length;
  const downloadedCount = downloadedTafsir.length;

  // Filter logic
  const filteredEditions = useMemo(() => {
    let result = [...TAFSIR_EDITIONS];

    if (showDownloadedOnly) {
      result = result.filter((e) => downloadedTafsir.includes(e.id));
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.nameAr.includes(searchQuery) ||
          e.author.toLowerCase().includes(q) ||
          e.languageName.toLowerCase().includes(q) ||
          e.description.toLowerCase().includes(q)
      );
    }

    if (languageFilter !== 'all') {
      if (languageFilter === 'other') {
        result = result.filter((e) => !['ar', 'en', 'ur'].includes(e.language));
      } else {
        result = result.filter((e) => e.language === languageFilter);
      }
    }

    if (categoryFilter !== 'all') {
      result = result.filter((e) => e.category === categoryFilter);
    }

    return result;
  }, [searchQuery, languageFilter, categoryFilter, showDownloadedOnly, downloadedTafsir]);

  // Group by category
  const groupedEditions = useMemo(() => {
    const groups: { category: typeof TAFSIR_CATEGORIES[number]; editions: TafsirEdition[] }[] = [];
    for (const cat of TAFSIR_CATEGORIES) {
      const editions = filteredEditions.filter((e) => e.category === cat.id);
      if (editions.length > 0) {
        groups.push({ category: cat, editions });
      }
    }
    return groups;
  }, [filteredEditions]);

  // Download handler
  const handleDownload = useCallback(
    async (edition: TafsirEdition) => {
      if (downloadingIds.has(edition.id)) return;
      setDownloadingIds((prev) => new Set(prev).add(edition.id));

      const loadingToast = toast.loading(`Downloading ${edition.name}...`, {
        description: 'Preparing tafsir data',
      });

      try {
        const res = await fetch(`/api/quran/tafsir/1?edition=${encodeURIComponent(edition.id)}`);
        // fetch resolves for 4xx/5xx — check before claiming success.
        if (!res.ok) throw new Error(`tafsir ${res.status}`);
        downloadTafsir(edition.id);
        setSelectedTafsir(edition.id);
        toast.dismiss(loadingToast);
        toast.success(`${edition.name} ready!`, {
          description: 'Set as your active tafsir.',
          icon: <Check className="h-4 w-4 text-emerald-600" />,
        });
      } catch (error) {
        toast.dismiss(loadingToast);
        toast.error(`Could not download ${edition.name}`, {
          description: error instanceof Error ? error.message : 'Please try again.',
        });
      } finally {
        setDownloadingIds((prev) => {
          const next = new Set(prev);
          next.delete(edition.id);
          return next;
        });
      }
    },
    [downloadingIds, downloadTafsir, setSelectedTafsir]
  );

  // Remove handler
  const handleRemove = useCallback(
    (edition: TafsirEdition) => {
      removeTafsir(edition.id);
      toast.info(`${edition.name} removed`, {
        description: 'Removed from your library.',
      });
    },
    [removeTafsir]
  );

  // Select handler
  const handleSelect = useCallback(
    (edition: TafsirEdition) => {
      setSelectedTafsir(edition.id);
      toast.success(`Now using ${edition.name}`, {
        description: 'Switched to this tafsir.',
        icon: <Star className="h-4 w-4 text-amber-500" />,
      });
    },
    [setSelectedTafsir]
  );

  const hasActiveFilters = searchQuery.trim() !== '' || languageFilter !== 'all' || categoryFilter !== 'all';

  return (
    <div className="flex flex-col h-full">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 px-4 pt-6 lg:pt-4 pb-7 lg:pb-5 text-white rounded-b-3xl relative overflow-hidden flex-shrink-0">
        {/* Decorative circles */}
        <div className="absolute -top-20 -right-20 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent to-black/10 pointer-events-none z-[1]" />

        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
          {/* Top row */}
          <div className="flex items-center gap-3 mb-4">
            <button
              onClick={() => setCurrentView('surah-list')}
              className="flex-shrink-0 w-9 h-9 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center hover:bg-white/20 transition-colors active:scale-95"
              aria-label="Go back"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex-1 min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Tafsir Library</h1>
              <p className="font-arabic text-emerald-100/70 text-sm sm:text-base" dir="rtl">
                مكتبة التفاسير
              </p>
            </div>
            <div className={`flex items-center gap-1.5 bg-white/10 backdrop-blur-sm rounded-full px-3 py-1.5`}>
              <Library className="h-3.5 w-3.5 text-emerald-200" />
              <span className="text-xs font-bold">{downloadedCount}</span>
              <span className="text-[10px] text-emerald-200/60">/ {totalEditions}</span>
            </div>
          </div>

          {/* Quick stats */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              <span className="text-xs font-medium">{featuredEditions.length} Featured</span>
            </div>
            <div className="flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-xl px-3 py-2">
              <Globe className="h-3.5 w-3.5 text-emerald-200" />
              <span className="text-xs font-medium">
                {new Set(TAFSIR_EDITIONS.map((e) => e.language)).size} Languages
              </span>
            </div>
            {downloadedCount > 0 && (
              <div className="flex items-center gap-2 bg-white/15 backdrop-blur-sm rounded-xl px-3 py-2">
                <Star className="h-3.5 w-3.5 text-amber-300" />
                <span className="text-xs font-medium truncate max-w-[120px]">
                  {TAFSIR_EDITIONS.find((e) => e.id === selectedTafsir)?.name.split('(')[0].trim() || 'None'}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Search & Filters (Sticky) ──────────────────────────────────── */}
      <div className="sticky top-0 z-20 bg-background/90 backdrop-blur-xl border-b border-border/40 flex-shrink-0">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 py-2.5 space-y-2">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tafsir by name, author, or language..."
              className="pl-10 pr-10 bg-muted/40 border-border/40 rounded-xl h-10 text-sm focus:bg-background transition-colors"
            />
            {(searchQuery || hasActiveFilters) && (
              <button
                onClick={() => { setSearchQuery(''); setLanguageFilter('all'); setCategoryFilter('all'); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Filter rows */}
          <div className="flex items-center gap-4">
            {/* Language pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-1">
              {LANGUAGE_FILTERS.map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => setLanguageFilter(lang.code)}
                  className={`flex-shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                    languageFilter === lang.code
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            {/* Downloaded only toggle */}
            {downloadedCount > 0 && (
              <button
                onClick={() => setShowDownloadedOnly(!showDownloadedOnly)}
                className={`flex-shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                  showDownloadedOnly
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                }`}
              >
                <Download className="h-3 w-3" />
                <span className="hidden sm:inline">Mine</span>
              </button>
            )}
          </div>

          {/* Category pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {CATEGORY_FILTERS.map((cat) => {
              const catInfo = cat.id !== 'all'
                ? TAFSIR_CATEGORIES.find((c) => c.id === cat.id)
                : null;
              return (
                <button
                  key={cat.id}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`flex-shrink-0 flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all ${
                    categoryFilter === cat.id
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  {catInfo ? <span>{catInfo.icon}</span> : null}
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── Scrollable Content ─────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto px-4 py-4 space-y-5">

          {/* ── Featured Section ───────────────────────────────────────── */}
          {!hasActiveFilters && !showDownloadedOnly && (
            <section>
              <div className="flex items-center gap-2 mb-3">
                <div className="w-6 h-6 rounded-lg bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center">
                  <Star className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                </div>
                <h2 className="text-sm font-bold text-foreground">Featured Tafsir</h2>
                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div
                className="flex gap-3 overflow-x-auto scrollbar-none pb-2 -mx-4 px-4"
                style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
              >
                {featuredEditions.map((edition) => (
                  <FeaturedCard
                    key={edition.id}
                    edition={edition}
                    isDownloaded={downloadedTafsir.includes(edition.id)}
                    isSelected={selectedTafsir === edition.id}
                    isDownloading={downloadingIds.has(edition.id)}
                    onDownload={() => handleDownload(edition)}
                    onRemove={() => handleRemove(edition)}
                    onSelect={() => handleSelect(edition)}
                  />
                ))}
              </div>
            </section>
          )}

          <Separator className="opacity-30" />

          {/* ── Results / Grid ────────────────────────────────────────── */}
          {filteredEditions.length === 0 ? (
            <div className="text-center py-20">
              <div className="w-16 h-16 rounded-2xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                <Search className="h-8 w-8 text-muted-foreground/30" />
              </div>
              <p className="text-sm font-semibold text-foreground mb-1">No tafsir found</p>
              <p className="text-xs text-muted-foreground max-w-[260px] mx-auto">
                Try adjusting your search or filters to find what you&apos;re looking for.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => { setSearchQuery(''); setLanguageFilter('all'); setCategoryFilter('all'); setShowDownloadedOnly(false); }}
              >
                Clear All Filters
              </Button>
            </div>
          ) : hasActiveFilters || showDownloadedOnly ? (
            /* Search/filter results — flat grid */
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-foreground">
                  {showDownloadedOnly ? 'My Library' : 'Results'}
                </h2>
                <span className="text-xs text-muted-foreground bg-muted/60 px-2 py-0.5 rounded-full">
                  {filteredEditions.length} edition{filteredEditions.length !== 1 ? 's' : ''}
                </span>
              </div>
              <motion.div
                variants={containerVariants}
                initial="hidden"
                animate="visible"
                className="grid grid-cols-2 lg:grid-cols-3 gap-3"
              >
                {filteredEditions.map((edition) => (
                  <TafsirCard
                    key={edition.id}
                    edition={edition}
                    isDownloaded={downloadedTafsir.includes(edition.id)}
                    isSelected={selectedTafsir === edition.id}
                    isDownloading={downloadingIds.has(edition.id)}
                    onDownload={() => handleDownload(edition)}
                    onRemove={() => handleRemove(edition)}
                    onSelect={() => handleSelect(edition)}
                  />
                ))}
              </motion.div>
            </section>
          ) : (
            <>{groupedEditions.map((group) => (
              <section key={group.category.id}>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-6 h-6 rounded-lg bg-muted/60 flex items-center justify-center">
                    <span className="text-sm">{group.category.icon}</span>
                  </div>
                  <h2 className="text-sm font-bold text-foreground">
                    {group.category.label}
                  </h2>
                  <span className="font-arabic text-xs text-muted-foreground" dir="rtl">
                    {group.category.labelAr}
                  </span>
                  <span className="text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded-full ml-auto">
                    {group.editions.length}
                  </span>
                </div>
                <motion.div
                  variants={containerVariants}
                  initial="hidden"
                  animate="visible"
                  className="grid grid-cols-2 lg:grid-cols-3 gap-3"
                >
                  {group.editions.map((edition) => (
                    <TafsirCard
                      key={edition.id}
                      edition={edition}
                      isDownloaded={downloadedTafsir.includes(edition.id)}
                      isSelected={selectedTafsir === edition.id}
                      isDownloading={downloadingIds.has(edition.id)}
                      onDownload={() => handleDownload(edition)}
                      onRemove={() => handleRemove(edition)}
                      onSelect={() => handleSelect(edition)}
                    />
                  ))}
                </motion.div>
              </section>
            ))}</>
          )}

          {/* Bottom spacer for scroll */}
          <div className="h-6" />
        </div>
      </div>
    </div>
  );
}