'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Languages,
  Check,
  Plus,
  Minus,
  X,
  ChevronDown,
  Library,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useQuranStore } from '@/stores/useQuranStore';
import { TRANSLATION_EDITIONS, getTranslationEditionById } from '@/data/translation-editions';
import { getTranslationLanguages } from '@/data/translation-editions';

// Translation color dots for visual distinction
const langColors: Record<string, string> = {
  en: 'bg-blue-500',
  tr: 'bg-red-500',
  az: 'bg-cyan-500',
  ka: 'bg-rose-500',
  fa: 'bg-purple-500',
  ur: 'bg-green-500',
  ru: 'bg-indigo-500',
  fr: 'bg-sky-500',
  de: 'bg-yellow-500',
  id: 'bg-orange-500',
  ms: 'bg-amber-500',
  bn: 'bg-emerald-500',
  hi: 'bg-orange-600',
  zh: 'bg-red-600',
  ar: 'bg-emerald-600',
  es: 'bg-yellow-600',
  it: 'bg-green-600',
  ja: 'bg-pink-500',
  ko: 'bg-blue-600',
  nl: 'bg-orange-500',
  pl: 'bg-red-500',
  ro: 'bg-blue-400',
  sv: 'bg-yellow-400',
  th: 'bg-purple-400',
  so: 'bg-teal-500',
  sq: 'bg-red-400',
  bs: 'bg-emerald-400',
  uz: 'bg-teal-400',
  ku: 'bg-amber-600',
};

function getLangColor(langCode: string): string {
  return langColors[langCode] || 'bg-gray-500';
}

export default function TranslationPicker() {
  const {
    settings,
    downloadedTranslations,
    toggleActiveTranslation,
    setActiveTranslations,
    setCurrentView,
  } = useQuranStore();

  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const activeTranslations = settings.activeTranslations || [settings.selectedTranslation];

  // Get downloaded editions
  const downloadedEditions = useMemo(() => {
    return downloadedTranslations
      .map(id => getTranslationEditionById(id))
      .filter(Boolean);
  }, [downloadedTranslations]);

  // Group by language
  const groupedByLang = useMemo(() => {
    const groups: Record<string, typeof downloadedEditions> = {};
    for (const ed of downloadedEditions) {
      if (!ed) continue;
      const key = ed.language;
      if (!groups[key]) groups[key] = [];
      groups[key].push(ed);
    }
    return groups;
  }, [downloadedEditions]);

  // Filter by search
  const filteredGroups = useMemo(() => {
    if (!searchQuery.trim()) return groupedByLang;
    const q = searchQuery.toLowerCase();
    const result: typeof groupedByLang = {};
    for (const [lang, editions] of Object.entries(groupedByLang)) {
      const filtered = editions.filter(
        e => e!.name.toLowerCase().includes(q) ||
             e!.author.toLowerCase().includes(q) ||
             e!.languageName.toLowerCase().includes(q)
      );
      if (filtered.length > 0) result[lang] = filtered;
    }
    return result;
  }, [groupedByLang, searchQuery]);

  const activeCount = activeTranslations.length;
  const totalCount = downloadedTranslations.length;

  // Get language name for a code
  const getLangName = (code: string) => {
    const ed = downloadedEditions.find(e => e?.language === code);
    return ed?.languageName || code.toUpperCase();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-white/80 hover:text-white hover:bg-white/10 h-8 gap-1.5 relative"
        >
          <Languages className="h-4 w-4" />
          <span className="text-xs hidden sm:inline">
            {activeCount > 1
              ? `${activeCount} translations`
              : getLangName(activeTranslations[0]?.split('.')[0] || 'en')
            }
          </span>
          {activeCount > 1 && (
            <span className="flex -space-x-1">
              {activeTranslations.slice(0, 3).map((tid, i) => (
                <span
                  key={tid}
                  className="w-3.5 h-3.5 rounded-full border border-white/40"
                  style={{
                    backgroundColor: getLangColor(tid.split('.')[0]),
                    zIndex: 3 - i,
                  }}
                />
              ))}
            </span>
          )}
          <ChevronDown className="h-3 w-3 opacity-60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        className="w-80 sm:w-96 p-0 z-50"
        sideOffset={8}
      >
        {/* Header */}
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center">
                <Languages className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h3 className="text-sm font-semibold">Active Translations</h3>
                <p className="text-[10px] text-muted-foreground">
                  {activeCount} of {totalCount} shown · Tap to toggle
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {activeCount > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-[10px] h-6 px-2 text-muted-foreground"
                  onClick={() => setActiveTranslations([activeTranslations[0]])}
                >
                  Clear all
                </Button>
              )}
            </div>
          </div>

          {/* Active pills preview */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            {activeTranslations.map(tid => {
              const ed = getTranslationEditionById(tid);
              if (!ed) return null;
              return (
                <Badge
                  key={tid}
                  variant="secondary"
                  className="text-[10px] gap-1 pl-1.5 pr-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-800/40"
                >
                  <span className={`w-2 h-2 rounded-full ${getLangColor(ed.language)}`} />
                  {ed.languageName}
                </Badge>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative">
            <input
              type="text"
              placeholder="Search translations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full h-8 px-3 text-xs bg-muted/50 border border-border/50 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500/30 focus:border-emerald-500/50 placeholder:text-muted-foreground/50"
              autoFocus
            />
            {searchQuery && (
              <button
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground/60 hover:text-foreground"
                onClick={() => setSearchQuery('')}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>

        <Separator />

        {/* Translation List */}
        <ScrollArea className="max-h-72">
          <div className="px-2 py-2 space-y-1">
            {Object.keys(filteredGroups).length === 0 && (
              <div className="text-center py-6 text-muted-foreground">
                <p className="text-xs">No translations found</p>
              </div>
            )}

            {Object.entries(filteredGroups).map(([langCode, editions]) => (
              <div key={langCode}>
                {/* Language group header */}
                <div className="flex items-center gap-1.5 px-2 py-1.5">
                  <span className={`w-2 h-2 rounded-full ${getLangColor(langCode)}`} />
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {getLangName(langCode)}
                  </span>
                  <span className="text-[10px] text-muted-foreground/50">
                    ({editions.length})
                  </span>
                </div>

                {editions.map(edition => {
                  if (!edition) return null;
                  const isActive = activeTranslations.includes(edition.id);
                  const isComingSoon = 'comingSoon' in edition && edition.comingSoon;

                  return (
                    <motion.button
                      key={edition.id}
                      onClick={() => !isComingSoon && toggleActiveTranslation(edition.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 text-left group ${
                        isActive
                          ? 'bg-emerald-50 dark:bg-emerald-950/30 ring-1 ring-emerald-200/50 dark:ring-emerald-800/40'
                          : 'hover:bg-muted/50'
                      } ${isComingSoon ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                      whileTap={{ scale: 0.98 }}
                    >
                      {/* Toggle indicator */}
                      <div
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all shrink-0 ${
                          isActive
                            ? 'bg-emerald-500 border-emerald-500 text-white'
                            : 'border-muted-foreground/30 group-hover:border-muted-foreground/50'
                        }`}
                      >
                        {isActive && <Check className="h-3 w-3" strokeWidth={3} />}
                      </div>

                      {/* Edition info */}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium truncate leading-tight">
                          {edition.icon} {edition.name}
                        </p>
                        <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                          {edition.author}
                          {edition.year ? ` · ${edition.year}` : ''}
                          {isComingSoon ? ' · Coming Soon' : ''}
                        </p>
                      </div>

                      {/* Language badge */}
                      <Badge
                        variant="outline"
                        className="text-[9px] px-1.5 py-0 border-border/30 shrink-0"
                      >
                        {edition.languageName}
                      </Badge>
                    </motion.button>
                  );
                })}
              </div>
            ))}
          </div>
        </ScrollArea>

        <Separator />

        {/* Footer */}
        <div className="px-4 py-2.5 flex items-center justify-between">
          <p className="text-[10px] text-muted-foreground">
            {activeCount} translation{activeCount !== 1 ? 's' : ''} active
          </p>
          <Button
            variant="ghost"
            size="sm"
            className="text-[10px] h-7 gap-1 text-emerald-600 dark:text-emerald-400 hover:text-emerald-700"
            onClick={() => {
              setOpen(false);
              setCurrentView('translations-library');
            }}
          >
            <Library className="h-3 w-3" />
            Browse All
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}