'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Languages,
  Check,
  Eye,
  BookOpen,
  Globe,
  Sparkles,
  Star,
  ChevronRight,
  Volume2,
  Download,
  HardDrive,
  Loader2,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { useT } from '@/lib/i18n';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useQuranStore } from '@/stores/useQuranStore';
import { translationOptions } from '@/data/surahs';
import { useTranslationDownloader } from '@/hooks/useTranslationDownloader';
import type { DownloadProgress } from '@/lib/translation-cache';

// ─── Language Metadata ─────────────────────────────────────────────
const LANGUAGE_META: Record<string, { flag: string; dir?: 'rtl' }> = {
  English: { flag: '🇬🇧' },
  Azerbaijani: { flag: '🇦🇿' },
  Urdu: { flag: '🇵🇰', dir: 'rtl' },
  Turkish: { flag: '🇹🇷' },
  Malay: { flag: '🇲🇾' },
  Indonesian: { flag: '🇮🇩' },
  Bengali: { flag: '🇧🇩' },
  Hindi: { flag: '🇮🇳' },
  French: { flag: '🇫🇷' },
  Spanish: { flag: '🇪🇸' },
  German: { flag: '🇩🇪' },
  Italian: { flag: '🇮🇹' },
  Russian: { flag: '🇷🇺' },
  Swedish: { flag: '🇸🇪' },
  Amharic: { flag: '🇪🇹' },
  Hausa: { flag: '🇳🇬' },
};

// ─── Language Family Color Groups ──────────────────────────────────
type FamilyKey = 'english' | 'south-caucasian' | 'asian' | 'european' | 'african';

const LANGUAGE_FAMILY: Record<string, FamilyKey> = {
  English: 'english',
  Azerbaijani: 'south-caucasian',
  Urdu: 'asian',
  Turkish: 'asian',
  Malay: 'asian',
  Indonesian: 'asian',
  Bengali: 'asian',
  Hindi: 'asian',
  French: 'european',
  Spanish: 'european',
  German: 'european',
  Italian: 'european',
  Russian: 'european',
  Swedish: 'european',
  Amharic: 'african',
  Hausa: 'african',
};

const FAMILY_STYLES: Record<FamilyKey, { bg: string; border: string; flagBg: string; flagBorder: string; accent: string }> = {
  english: {
    bg: 'bg-blue-50 dark:bg-blue-950/20',
    border: 'border-blue-100 dark:border-blue-900/40',
    flagBg: 'bg-blue-100 dark:bg-blue-900/30',
    flagBorder: 'border-blue-200 dark:border-blue-800/40',
    accent: 'text-blue-600 dark:text-blue-400',
  },
  'south-caucasian': {
    bg: 'bg-red-50 dark:bg-red-950/20',
    border: 'border-red-100 dark:border-red-900/40',
    flagBg: 'bg-red-100 dark:bg-red-900/30',
    flagBorder: 'border-red-200 dark:border-red-800/40',
    accent: 'text-red-600 dark:text-red-400',
  },
  asian: {
    bg: 'bg-amber-50 dark:bg-amber-950/20',
    border: 'border-amber-100 dark:border-amber-900/40',
    flagBg: 'bg-amber-100 dark:bg-amber-900/30',
    flagBorder: 'border-amber-200 dark:border-amber-800/40',
    accent: 'text-amber-600 dark:text-amber-400',
  },
  european: {
    bg: 'bg-purple-50 dark:bg-purple-950/20',
    border: 'border-purple-100 dark:border-purple-900/40',
    flagBg: 'bg-purple-100 dark:bg-purple-900/30',
    flagBorder: 'border-purple-200 dark:border-purple-800/40',
    accent: 'text-purple-600 dark:text-purple-400',
  },
  african: {
    bg: 'bg-teal-50 dark:bg-teal-950/20',
    border: 'border-teal-100 dark:border-teal-900/40',
    flagBg: 'bg-teal-100 dark:bg-teal-900/30',
    flagBorder: 'border-teal-200 dark:border-teal-800/40',
    accent: 'text-teal-600 dark:text-teal-400',
  },
};

function getFamilyStyle(language: string) {
  const key = LANGUAGE_FAMILY[language] ?? 'english';
  return FAMILY_STYLES[key];
}

const COMMUNITY_AUTHORS = ['Alikhan Musayev'];

// ─── Decorative Pattern ────────────────────────────────────────────
function HeroPattern() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {/* Large subtle circle */}
      <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/[0.03]" />
      <div className="absolute -bottom-10 -left-10 w-48 h-48 rounded-full bg-white/[0.02]" />
      {/* Geometric lines */}
      <svg
        className="absolute top-2 right-6 opacity-[0.06]"
        width="100"
        height="100"
        viewBox="0 0 100 100"
        fill="none"
      >
        <path d="M50 5 L58 35 L90 35 L65 55 L73 85 L50 67 L27 85 L35 55 L10 35 L42 35 Z" stroke="white" strokeWidth="1" fill="none" />
        <circle cx="50" cy="50" r="40" stroke="white" strokeWidth="0.6" fill="none" />
      </svg>
    </div>
  );
}

// ─── Translation Preview Dialog ───────────────────────────────────
function PreviewDialog({
  translationId,
  translationName,
  language,
  open,
  onOpenChange,
}: {
  translationId: string;
  translationName: string;
  language: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useT();
  const { data, isLoading } = useQuery({
    queryKey: ['translation-preview', translationId],
    queryFn: async () => {
      const res = await fetch(
        `/api/quran/surah/1?edition=quran-uthmani&translations=${translationId}`
      );
      if (!res.ok) throw new Error('Failed to load preview');
      return res.json();
    },
    enabled: open,
    staleTime: 1000 * 60 * 10,
  });

  const langMeta = LANGUAGE_META[language];
  const isRtl = langMeta?.dir === 'rtl';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg sm:max-w-2xl max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg">
            <span className="text-xl">{langMeta?.flag}</span>
            <span className="text-neutral-800 dark:text-neutral-200">{translationName}</span>
            <Badge variant="secondary" className="text-xs font-normal">
              {language}
            </Badge>
          </DialogTitle>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {t('quran.translationsLibrary.previewFromSurah')}
          </p>
        </DialogHeader>

        <Separator />

        {isLoading ? (
          <div className="space-y-5 py-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-2">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-5 w-3/4" />
              </div>
            ))}
          </div>
        ) : data?.data?.ayahs ? (
          <div className="space-y-5 py-2">
            {data.data.ayahs.slice(0, 4).map((ayah: { number: number; numberInSurah: number; text: string }, idx: number) => (
              <motion.div
                key={ayah.number}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                className="group"
              >
                <div className="flex items-start gap-3">
                  <span className="flex-shrink-0 mt-1 w-7 h-7 rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center">
                    {ayah.numberInSurah}
                  </span>
                  <div className="flex-1 space-y-2">
                    <p
                      className="text-right text-xl leading-loose font-arabic text-neutral-900 dark:text-neutral-100"
                      dir="rtl"
                      lang="ar"
                    >
                      {ayah.text}
                    </p>
                    {data?.translation?.ayahs?.[idx]?.text && (
                      <p
                        className={`text-sm leading-relaxed text-neutral-600 dark:text-neutral-400 ${isRtl ? 'text-right' : 'text-left'}`}
                        dir={isRtl ? 'rtl' : 'ltr'}
                      >
                        {data.translation.ayahs[idx].text}
                      </p>
                    )}
                  </div>
                </div>
                {idx < 3 && <Separator className="mt-4 opacity-50" />}
              </motion.div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-neutral-500 dark:text-neutral-500 py-4 text-center">
            {t('quran.translationsLibrary.unableToLoadPreview')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ─── Translation Card ─────────────────────────────────────────────

function TranslationCard({
  translation,
  isSelected,
  index,
  onSelect,
  onPreview,
  downloadProgress,
}: {
  translation: (typeof translationOptions)[number];
  isSelected: boolean;
  index: number;
  onSelect: () => void;
  onPreview: () => void;
  downloadProgress?: DownloadProgress | null;
}) {
  const t = useT();
  const langMeta = LANGUAGE_META[translation.language];
  const style = getFamilyStyle(translation.language);
  const isCommunity = translation.author && COMMUNITY_AUTHORS.includes(translation.author);
  const dlPct = downloadProgress ? Math.round((downloadProgress.completed / downloadProgress.total) * 100) : 0;
  const dlDone = downloadProgress ? downloadProgress.completed >= downloadProgress.total : false;
  const dlActive = downloadProgress ? downloadProgress.isDownloading : false;
  const downloadStatusEl = dlPct > 0 ? (
    <div className="mt-1.5 flex items-center gap-1.5">
      {dlActive ? (
        <><Loader2 className="h-3 w-3 text-violet-500 animate-spin" /><span className="text-[10px] text-violet-600 dark:text-violet-400">{dlPct}%</span></>
      ) : dlDone ? (
        <><Download className="h-3 w-3 text-emerald-500" /><span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">{t('quran.translationsLibrary.cachedOfflineReady')}</span></>
      ) : null}
    </div>
  ) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: index * 0.04, ease: 'easeOut' }}
    >
      <Card
        className={`
          relative overflow-hidden p-4 sm:p-5 transition-all duration-200
          hover:shadow-lg hover:scale-[1.01]
          border ${style.border} ${style.bg}
          ${isSelected
            ? 'ring-2 ring-emerald-500/50 shadow-emerald-200/50 dark:shadow-emerald-900/30'
            : ''
          }
        `}
      >
        {/* Currently selected badge */}
        {isSelected && (
          <div className="absolute top-3 right-3 z-10">
            <Badge className="bg-emerald-600 text-white hover:bg-emerald-600 text-[10px] px-2 py-0 shadow-sm gap-0.5">
              <Check className="h-3 w-3 mr-0.5" />
              {t('quran.translationsLibrary.active')}
            </Badge>
          </div>
        )}

        <div className="flex items-start gap-3 sm:gap-4">
          {/* Left: Flag */}
          <div
            className={`
              flex-shrink-0 w-12 h-12 sm:w-14 sm:h-14 rounded-xl flex items-center justify-center
              text-2xl sm:text-3xl border ${style.flagBorder} ${style.flagBg}
            `}
          >
            {langMeta?.flag ?? '🌐'}
          </div>

          {/* Middle: Info */}
          <div className="min-w-0 flex-1 pt-0.5">
            {/* Community badge for Alikhan Musavey */}
            {isCommunity && (
              <div className="mb-1.5">
                <Badge
                  className="bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40 text-[10px] px-1.5 py-0 gap-0.5 hover:bg-amber-100"
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {t('quran.translationsLibrary.communityTranslation')}
                </Badge>
              </div>
            )}

            <h3 className="font-bold text-sm sm:text-base text-neutral-800 dark:text-neutral-200 truncate leading-tight">
              {translation.name}
            </h3>
            <p className="text-xs sm:text-sm text-neutral-600 dark:text-neutral-400 mt-0.5">
              {translation.language}
            </p>

            {/* Author */}
            {translation.author && (
              <p className={`text-xs mt-1 ${isCommunity ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-neutral-500 dark:text-neutral-500'}`}>
                {t('common.by')} {translation.author}
              </p>
            )}

            {downloadStatusEl}
          </div>

          {/* Right: Actions */}
          <div className="flex items-center gap-1.5 flex-shrink-0 pt-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-neutral-500 dark:text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
              onClick={onPreview}
              title={t('quran.translationsLibrary.previewTranslation')}
            >
              <Eye className="h-4 w-4" />
            </Button>
            {!isSelected ? (
              <Button
                size="sm"
                className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
                onClick={onSelect}
              >
                {t('quran.translationsLibrary.add')}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs text-red-600 dark:text-red-400 border-red-200 dark:border-red-800/50 hover:bg-red-50 dark:hover:bg-red-950/20"
                onClick={onSelect}
              >
                {t('quran.translationsLibrary.remove')}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </motion.div>
  );
}

// ─── Main Component ───────────────────────────────────────────────
export default function TranslationsLibrary() {
  const t = useT();
  const { settings, updateSettings } = useQuranStore();
  const [activeTab, setActiveTab] = useState('All');
  const [previewTarget, setPreviewTarget] = useState<(typeof translationOptions)[number] | null>(null);

  // Compute unique languages
  const uniqueLanguages = useMemo(() => {
    const langs = new Set(translationOptions.map((t) => t.language));
    return ['All', ...Array.from(langs).sort()];
  }, []);

  // Filtered translations
  const filteredTranslations = useMemo(() => {
    if (activeTab === 'All') return translationOptions;
    return translationOptions.filter((t) => t.language === activeTab);
  }, [activeTab]);

  // Currently active translation info (first one, for "Active Translations" card display)
  const activeTranslation = useMemo(
    () => translationOptions.find((t) => t.id === settings.selectedTranslations[0]),
    [settings.selectedTranslations]
  );

  // Stats
  const totalTranslations = translationOptions.length;
  const totalLanguages = uniqueLanguages.length - 1;

  const { getProgress, cacheInfo, clearAll } = useTranslationDownloader();

  const handleSelect = (id: string, name: string) => {
    const current = settings.selectedTranslations;
    const isActive = current.includes(id);
    if (isActive) {
      if (current.length <= 1) {
        toast.error(t('quran.translationsLibrary.atLeastOneRequired'));
        return;
      }
      updateSettings({ selectedTranslations: current.filter(tid => tid !== id) });
      toast.success(t('quran.translationsLibrary.translationRemoved'), { description: t('quran.translationsLibrary.removedDesc', { name }) });
    } else {
      if (current.length >= 5) {
        toast.error(t('quran.translationsLibrary.max5Translations'));
        return;
      }
      updateSettings({ selectedTranslations: [...current, id] });
      toast.success(t('quran.translationsLibrary.translationAdded'), { description: t('quran.translationsLibrary.nowShowingDesc', { name }) });
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ── Hero Header ── */}
      <div className="relative bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-6 lg:pt-5 pb-6 lg:pb-5 text-white rounded-b-3xl overflow-hidden">
        <HeroPattern />

        <div className="relative max-w-3xl lg:max-w-5xl mx-auto">
          <div className="flex items-center gap-3 mb-1">
            <div className="p-2 rounded-xl bg-white/10 backdrop-blur-sm">
              <Languages className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{t('quran.translationsLibrary.title')}</h1>
              <p className="text-sky-200/60 text-sm font-arabic" lang="ar" dir="rtl">
                الترجمات
              </p>
            </div>
          </div>
          <p className="text-sky-100/70 text-sm sm:text-base mt-1">
            {t('quran.translationsLibrary.subtitle', { count: totalLanguages })}
          </p>
        </div>
      </div>

      {/* ── Scrollable Content ── */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5">
        <div className="max-w-3xl lg:max-w-5xl mx-auto space-y-5">

          {/* ── Stats Section ── */}
          <div className="grid grid-cols-4 gap-3">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 }}
              className="flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl bg-gradient-to-br from-[#1a2e3d] to-[#142535] border border-white/10 shadow-sm"
            >
              <BookOpen className="h-5 w-5 text-sky-400" />
              <span className="text-lg sm:text-xl font-bold text-white">
                {totalTranslations}
              </span>
              <span className="text-[11px] sm:text-xs text-sky-200/80 text-center leading-tight">
                {t('quran.translationsLibrary.translations')}
              </span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl bg-gradient-to-br from-[#1a2e3d] to-[#142535] border border-white/10 shadow-sm"
            >
              <Globe className="h-5 w-5 text-emerald-400" />
              <span className="text-lg sm:text-xl font-bold text-white">
                {totalLanguages}
              </span>
              <span className="text-[11px] sm:text-xs text-sky-200/80 text-center leading-tight">
                {t('quran.translationsLibrary.languages')}
              </span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl bg-gradient-to-br from-[#1a2e3d] to-[#142535] border border-white/10 shadow-sm"
            >
              <HardDrive className="h-5 w-5 text-violet-400" />
              <span className="text-lg sm:text-xl font-bold text-white">
                {cacheInfo.sizeMB}
              </span>
              <span className="text-[11px] sm:text-xs text-sky-200/80 text-center leading-tight">
                {t('quran.translationsLibrary.cached')}
              </span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
              className="flex flex-col items-center gap-1.5 p-3 sm:p-4 rounded-xl bg-gradient-to-br from-[#1a2e3d] to-[#142535] border border-white/10 shadow-sm"
            >
              <Sparkles className="h-5 w-5 text-amber-400" />
              <span className="text-[11px] sm:text-xs text-sky-200/80 text-center leading-tight">
                {t('quran.translationsLibrary.active')}
              </span>
              <span className="text-sm sm:text-base font-semibold text-white text-center leading-tight line-clamp-2">
                {activeTranslation?.name ?? t('quran.translationsLibrary.none')}
              </span>
            </motion.div>
          </div>

          {/* ── Download Progress Card ── */}
          {settings.selectedTranslations.some(tid => {
            const p = getProgress(tid);
            return p && p.isDownloading;
          }) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card className="p-4 border-violet-200 dark:border-violet-800/40 bg-violet-50/50 dark:bg-violet-950/20">
                <div className="flex items-center gap-2 mb-3">
                  <Loader2 className="h-4 w-4 text-violet-500 animate-spin" />
                  <span className="text-sm font-semibold text-violet-700 dark:text-violet-300">{t('quran.translationsLibrary.downloadingTranslations')}</span>
                  <span className="text-[10px] text-muted-foreground ml-auto">{t('quran.translationsLibrary.autoDownloadInProgress')}</span>
                </div>
                <div className="space-y-2">
                  {settings.selectedTranslations.map(tid => {
                    const p = getProgress(tid);
                    if (!p) return null;
                    const opt = translationOptions.find(o => o.id === tid);
                    const pct = Math.round((p.completed / p.total) * 100);
                    return (
                      <div key={tid} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-foreground font-medium truncate max-w-[60%]">{opt?.name ?? tid}</span>
                          <span className="text-muted-foreground tabular-nums">
                            {t('quran.surahsProgress', { completed: p.completed, total: p.total })}{p.failed > 0 ? ` (${t('quran.translationsLibrary.surahsFailed', { count: p.failed })})` : ''}
                          </span>
                        </div>
                        <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${pct >= 100 ? 'bg-emerald-500' : 'bg-violet-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="text-[10px] text-muted-foreground mt-2.5">{t('quran.translationsLibrary.autoDownloadNote')}</p>
              </Card>
            </motion.div>
          )}

          {/* ── Cache Info + Clear ── */}
          {cacheInfo.entries > 0 && !settings.selectedTranslations.some(tid => getProgress(tid)?.isDownloading) && (
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <Card className="p-3 border-border/40">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Download className="h-4 w-4 text-emerald-500" />
                    <div>
                      <p className="text-xs font-semibold text-foreground">{t('quran.translationsLibrary.translationsCached')}</p>
                      <p className="text-[10px] text-muted-foreground">{t('quran.translationsLibrary.entriesOffline', { entries: cacheInfo.entries, size: cacheInfo.sizeMB })}</p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs text-destructive hover:text-destructive h-7"
                    onClick={() => { clearAll(); toast.success(t('quran.translationsLibrary.cacheCleared')); }}
                  >
                    <Trash2 className="h-3 w-3 mr-1" /> {t('quran.translationsLibrary.clear')}
                  </Button>
                </div>
              </Card>
            </motion.div>
          )}

          {/* ── Currently Active Card ── */}
          {activeTranslation && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 }}
            >
              <Card className="relative overflow-hidden p-4 sm:p-5 border-0">
                {/* Gradient border effect */}
                <div className="absolute inset-0 rounded-lg bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-500 p-[2px]">
                  <div className="w-full h-full rounded-[calc(var(--radius)-2px)] bg-white dark:bg-neutral-900" />
                </div>

                <div className="relative">
                  <div className="flex items-center gap-2 mb-3 flex-wrap">
                    <Star className="h-4 w-4 text-amber-500 flex-shrink-0" />
                    <span className="text-sm font-bold text-neutral-800 dark:text-neutral-200">
                      {t('quran.translationsLibrary.activeTranslations', { count: settings.selectedTranslations.length })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {settings.selectedTranslations.map(tid => {
                      const opt = translationOptions.find(o => o.id === tid);
                      if (!opt) return null;
                      const meta = LANGUAGE_META[opt.language];
                      return (
                        <div key={tid} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-muted/60 border border-border/40">
                          <span className="text-sm">{meta?.flag ?? '🌐'}</span>
                          <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">{opt.language}</span>
                          {opt.author && (
                            <span className="text-[10px] text-neutral-500">· {opt.author}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </Card>
            </motion.div>
          )}

          {/* ── Language Filter Tabs ── */}
          <div className="w-full overflow-x-auto -mx-1 px-1 scrollbar-none">
            <Tabs value={activeTab} onValueChange={setActiveTab}>
              <TabsList className="w-full justify-start bg-muted/60 dark:bg-muted/30 h-auto p-1 flex-wrap">
                {uniqueLanguages.map((lang) => {
                  const flag =
                    lang !== 'All'
                      ? LANGUAGE_META[lang]?.flag
                      : '🌍';
                  const count =
                    lang === 'All'
                      ? translationOptions.length
                      : translationOptions.filter((t) => t.language === lang).length;

                  return (
                    <TabsTrigger
                      key={lang}
                      value={lang}
                      className="text-xs sm:text-sm px-2.5 sm:px-3 py-1.5 data-[state=active]:bg-[#142d3f] data-[state=active]:text-white data-[state=active]:shadow-sm gap-1"
                    >
                      <span>{flag}</span>
                      <span className="hidden sm:inline">{lang}</span>
                      <span className="sm:hidden">{lang.length > 4 ? lang.slice(0, 3) : lang}</span>
                      <span className="text-[10px] opacity-60 ml-0.5">{count}</span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </Tabs>
          </div>

          {/* ── Translation Cards Grid ── */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            >
              {filteredTranslations.map((translation, idx) => (
                <TranslationCard
                  key={translation.id}
                  translation={translation}
                  isSelected={settings.selectedTranslations.includes(translation.id)}
                  index={idx}
                  onSelect={() => handleSelect(translation.id, translation.name)}
                  onPreview={() => setPreviewTarget(translation)}
                  downloadProgress={getProgress(translation.id)}
                />
              ))}
            </motion.div>
          </AnimatePresence>

          {/* Empty state */}
          {filteredTranslations.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Globe className="h-10 w-10 text-neutral-300 dark:text-neutral-700 mb-3" />
              <p className="text-sm text-neutral-600 dark:text-neutral-400">
                {t('quran.translationsLibrary.noTranslationsForLang')}
              </p>
            </div>
          )}

          {/* Bottom spacing */}
          <div className="h-4" />
        </div>
      </div>

      {/* ── Preview Dialog ── */}
      {previewTarget && (
        <PreviewDialog
          translationId={previewTarget.id}
          translationName={previewTarget.name}
          language={previewTarget.language}
          open={!!previewTarget}
          onOpenChange={(open) => {
            if (!open) setPreviewTarget(null);
          }}
        />
      )}
    </div>
  );
}