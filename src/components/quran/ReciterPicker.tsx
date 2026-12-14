'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Volume2, Check, ChevronDown, Search, Play, Pause } from 'lucide-react';
import { useQuranStore } from '@/stores/useQuranStore';
import { useReciters } from '@/hooks/useReciters';
import type { Reciter } from '@/lib/quran-types';
import { useT } from '@/lib/i18n';

interface ReciterPickerProps {
  variant?: 'full' | 'compact';
  onSelect?: () => void;
}

export function ReciterPicker({ variant = 'full', onSelect }: ReciterPickerProps) {
  const t = useT();
  const { settings, updateSettings, isPlaying, currentPlayingAyah } = useQuranStore();
  const { reciters } = useReciters();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');

  const current = reciters.find(r => r.id === settings.selectedReciter) || reciters[0];

  const filtered = search.trim()
    ? reciters.filter(r =>
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.nameArabic.includes(search) ||
        r.style.toLowerCase().includes(search.toLowerCase())
      )
    : reciters;

  const handleSelect = (r: Reciter) => {
    updateSettings({ selectedReciter: r.id });
    setOpen(false);
    onSelect?.();
  };

  if (variant === 'compact') {
    return (
      <div className="relative">
        <button
          onClick={(e) => { e.stopPropagation(); setOpen(!open); }}
          className="w-full flex items-center gap-2 py-1.5 px-2.5 rounded-lg text-xs hover:bg-muted/60 transition-colors"
        >
          <Volume2 className="h-3.5 w-3.5 text-purple-500 shrink-0" />
          <span className="flex-1 text-start truncate font-medium">{current.name}</span>
          <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="absolute z-50 left-0 right-0 mt-1 bg-card border border-border rounded-xl shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="max-h-56 overflow-y-auto p-1.5 space-y-0.5">
                {filtered.map(r => (
                  <button
                    key={r.id}
                    onClick={() => handleSelect(r)}
                    className={`w-full flex items-center gap-2.5 py-2 px-2.5 rounded-lg text-xs text-left transition-colors ${
                      r.id === settings.selectedReciter
                        ? 'bg-emerald-50 dark:bg-emerald-900/20'
                        : 'hover:bg-muted/60'
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      r.id === settings.selectedReciter
                        ? 'bg-emerald-100 dark:bg-emerald-800/30'
                        : 'bg-muted'
                    }`}>
                      <Mic className={`h-3.5 w-3.5 ${
                        r.id === settings.selectedReciter ? 'text-emerald-600' : 'text-muted-foreground'
                      }`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{r.name}</p>
                      <p className="text-[10px] text-muted-foreground">{r.style}</p>
                    </div>
                    {r.id === settings.selectedReciter && <Check className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // Full variant
  return (
    <div className="space-y-2">
      {!open ? (
        <button
          onClick={(e) => { e.stopPropagation(); setOpen(true); }}
          className="w-full flex items-center gap-3 p-3 rounded-xl border border-border hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20 transition-all group"
        >
          <div className="w-10 h-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center shrink-0">
            <Mic className="h-5 w-5 text-purple-600 dark:text-purple-400" />
          </div>
          <div className="flex-1 min-w-0 text-left">
            <p className="text-sm font-semibold truncate">{current.name}</p>
            <p className="text-[11px] text-muted-foreground">
              {current.style} · {current.nameArabic}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isPlaying && currentPlayingAyah && (
              <span className="flex items-center gap-1 text-[10px] text-emerald-600 bg-emerald-50 dark:bg-emerald-900/30 px-2 py-0.5 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {t('quran.playing')}
              </span>
            )}
            <ChevronDown className={`h-4 w-4 text-muted-foreground group-hover:text-foreground transition-transform ${open ? 'rotate-180' : ''}`} />
          </div>
        </button>
      ) : (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="border border-border rounded-xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Search */}
          <div className="p-3 border-b border-border bg-muted/30">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="text"
                placeholder={t('quran.searchReciters')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-9 ps-9 pe-3 rounded-lg bg-background border border-border text-xs focus:outline-none focus:border-emerald-400"
                autoFocus
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          </div>

          {/* List */}
          <div className="max-h-72 overflow-y-auto p-2 space-y-1">
            {filtered.map((r, i) => (
              <motion.button
                key={r.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i * 0.02 }}
                onClick={() => handleSelect(r)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-all ${
                  r.id === settings.selectedReciter
                    ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 shadow-sm'
                    : 'hover:bg-muted/60 border border-transparent'
                }`}
              >
                {/* Avatar */}
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-lg ${
                  r.id === settings.selectedReciter
                    ? 'bg-emerald-100 dark:bg-emerald-800/30'
                    : 'bg-muted'
                }`}>
                  🎙️
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold truncate">{r.name}</p>
                    {r.id === settings.selectedReciter && (
                      <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground font-arabic mt-0.5" dir="rtl">{r.nameArabic}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full text-muted-foreground">
                      {r.style}
                    </span>
                    {r.folder && (
                      <span className="text-[10px] bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 px-1.5 py-0.5 rounded-full">
                        everyayah.com
                      </span>
                    )}
                    {r.quality && (
                      <span className="text-[10px] bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 px-1.5 py-0.5 rounded-full">
                        {r.quality}kbps
                      </span>
                    )}
                  </div>
                </div>
              </motion.button>
            ))}
            {filtered.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-8">{t('quran.noRecitersMatch', { query: search })}</p>
            )}
          </div>
        </motion.div>
      )}
    </div>
  );
}
