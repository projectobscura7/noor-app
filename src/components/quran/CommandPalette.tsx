'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { useQuranStore } from '@/stores/useQuranStore';
import { surahs } from '@/data/surahs';

export default function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { setCurrentSurah, setCurrentView, setSidebarOpen, setCurrentSurahData, setTranslationData } = useQuranStore();

  const filteredSurahs = useMemo(() => {
    if (!query.trim()) return surahs;
    const q = query.toLowerCase().trim();
    return surahs.filter(
      (s) =>
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(query) ||
        s.number.toString() === q
    );
  }, [query]);

  // Reset selected index when query changes
  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    setSelectedIndex(0);
  }, []);

  // Keyboard shortcut to open
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Focus input when dialog opens
  useEffect(() => {
    if (open) {
      // Small delay to ensure the dialog is mounted
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [open]);

  const handleSelect = useCallback(
    (surahNumber: number) => {
      setCurrentSurah(surahNumber);
      setCurrentSurahData(null);
      setTranslationData(null);
      setCurrentView('reader');
      setSidebarOpen(false);
      setOpen(false);
      setQuery('');
    },
    [setCurrentSurah, setCurrentSurahData, setTranslationData, setCurrentView, setSidebarOpen]
  );

  // Keyboard navigation inside the dialog
  const handleDialogKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev < filteredSurahs.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredSurahs.length - 1
        );
      } else if (e.key === 'Enter' && filteredSurahs[selectedIndex]) {
        e.preventDefault();
        handleSelect(filteredSurahs[selectedIndex].number);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    },
    [filteredSurahs, selectedIndex, handleSelect]
  );

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current) return;
    const selectedEl = listRef.current.querySelector(`[data-index="${selectedIndex}"]`);
    if (selectedEl) {
      selectedEl.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (!isOpen) setQuery('');
    }}>
      <DialogContent
        showCloseButton={false}
        className="top-[15%] translate-y-0 p-0 gap-0 max-w-lg sm:max-w-lg rounded-2xl overflow-hidden border-border/60 shadow-2xl"
        onKeyDown={handleDialogKeyDown}
      >
        <DialogTitle className="sr-only">Quick Jump to Surah</DialogTitle>
        <DialogDescription className="sr-only">Search and navigate to any of the 114 surahs</DialogDescription>

        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border/40 bg-muted/30">
          <Search className="h-5 w-5 text-muted-foreground flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Type to search surahs..."
            className="flex-1 bg-transparent text-base font-medium placeholder:text-muted-foreground/60 outline-none text-foreground"
            spellCheck={false}
            autoComplete="off"
          />
          <kbd className="hidden sm:flex items-center gap-1 px-2 py-0.5 rounded-md bg-muted text-[10px] text-muted-foreground font-medium border border-border/50">
            ESC
          </kbd>
        </div>

        {/* Subtitle */}
        <div className="px-4 py-2 bg-muted/20">
          <p className="text-xs text-muted-foreground">
            {query.trim() ? `${filteredSurahs.length} surah${filteredSurahs.length !== 1 ? 's' : ''} found` : '114 surahs available'}
          </p>
        </div>

        {/* Surah List */}
        <div
          ref={listRef}
          className="max-h-[360px] overflow-y-auto px-2 py-1 custom-scrollbar"
        >
          {filteredSurahs.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <Search className="h-8 w-8 mb-3 opacity-40" />
              <p className="text-sm font-medium">No surahs found</p>
              <p className="text-xs mt-1 opacity-70">Try a different search term</p>
            </div>
          ) : (
            <div className="space-y-0.5">
              {filteredSurahs.map((surah, index) => (
                <button
                  key={surah.number}
                  data-index={index}
                  className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-start transition-colors duration-100 ${
                    index === selectedIndex
                      ? 'bg-emerald-50 dark:bg-emerald-950/40'
                      : 'hover:bg-muted/50'
                  }`}
                  onClick={() => handleSelect(surah.number)}
                  onMouseEnter={() => setSelectedIndex(index)}
                >
                  {/* Hexagonal Number Badge */}
                  <div className="flex-shrink-0 relative w-10 h-10">
                    <svg viewBox="0 0 48 48" className="w-full h-full">
                      <path
                        d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        className={
                          index === selectedIndex
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-emerald-600/60 dark:text-emerald-500/40'
                        }
                      />
                      {index === selectedIndex && (
                        <path
                          d="M24 2 L44 14 L44 34 L24 46 L4 34 L4 14 Z"
                          fill="currentColor"
                          fillOpacity="0.06"
                          className="text-emerald-600"
                        />
                      )}
                    </svg>
                    <span className={`absolute inset-0 flex items-center justify-center text-xs font-bold ${
                      index === selectedIndex ? 'text-emerald-700 dark:text-emerald-300' : 'text-foreground'
                    }`}>
                      {surah.number}
                    </span>
                  </div>

                  {/* Surah Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className={`text-sm font-semibold truncate ${
                        index === selectedIndex ? 'text-emerald-700 dark:text-emerald-300' : 'text-foreground'
                      }`}>
                        {surah.englishName}
                      </h3>
                      <span className="text-[11px] text-muted-foreground flex-shrink-0">
                        {surah.numberOfAyahs} verses
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 truncate ${
                      index === selectedIndex ? 'text-emerald-600/70 dark:text-emerald-400/70' : 'text-muted-foreground'
                    }`}>
                      {surah.name} · {surah.englishNameTranslation}
                    </p>
                  </div>

                  {/* Revelation type badge */}
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-md font-medium flex-shrink-0 ${
                    surah.revelationType === 'Meccan'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                      : 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400'
                  }`}>
                    {surah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-border/40 bg-muted/20">
          <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border/50 font-mono">↑↓</kbd>
              Navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border/50 font-mono">↵</kbd>
              Open
            </span>
            <span className="flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-muted border border-border/50 font-mono">esc</kbd>
              Close
            </span>
          </div>
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded bg-muted border border-border/50 font-mono">⌘K</kbd>
            <kbd className="sm:hidden inline-flex items-center px-1.5 py-0.5 rounded bg-muted border border-border/50 font-mono">Ctrl+K</kbd>
            to toggle
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}