'use client';

import { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Globe, Check, ChevronDown } from 'lucide-react';
import { useI18nStore, useT, LOCALES, type Locale } from '@/lib/i18n';

export default function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale: currentLocale, setLocale } = useI18nStore();
  const t = useT();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const currentLocaleInfo = LOCALES.find((l) => l.code === currentLocale) ?? LOCALES[0];

  // Close on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [open]);

  if (compact) {
    return (
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen(!open)}
          className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors touch-target"
          title={t('settings.appLanguage')}
          aria-label={t('settings.appLanguage')}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <span className="text-sm leading-none">{currentLocaleInfo.flag}</span>
          <span className="hidden sm:inline">{currentLocaleInfo.nativeName}</span>
          <ChevronDown className={`h-3 w-3 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -4, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.96 }}
              transition={{ duration: 0.12 }}
              className="absolute end-0 top-full mt-1.5 z-[100] min-w-[160px] bg-popover rounded-xl border border-border shadow-xl shadow-black/10 overflow-hidden"
            >
              <div className="p-1">
                {LOCALES.map((locale) => {
                  const isActive = currentLocale === locale.code;
                  return (
                    <button
                      key={locale.code}
                      onClick={() => {
                        setLocale(locale.code);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-start touch-target ${
                        isActive
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'text-foreground hover:bg-muted/60'
                      }`}
                    >
                      <span className="text-base leading-none">{locale.flag}</span>
                      <span className="flex-1">{locale.nativeName}</span>
                      {isActive && <Check className="h-3.5 w-3.5 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  // Full size (for sidebar)
  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <div className="w-8 h-8 rounded-lg flex items-center justify-center group-hover:bg-muted/80">
          <Globe className="h-4 w-4" />
        </div>
        <div className="flex-1 min-w-0 text-start">
          <p className="text-sm font-medium truncate">
            {currentLocaleInfo.flag} {currentLocaleInfo.nativeName}
          </p>
        </div>
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/20 backdrop-blur-[1px]"
              onClick={() => setOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.15 }}
              className="absolute start-full top-0 ms-2 z-50 min-w-[200px] bg-popover rounded-xl border border-border shadow-xl shadow-black/10 overflow-hidden"
            >
              <div className="p-1.5">
                <p className="px-3 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                  {t('settings.language')}
                </p>
                {LOCALES.map((locale) => {
                  const isActive = currentLocale === locale.code;
                  return (
                    <button
                      key={locale.code}
                      onClick={() => {
                        setLocale(locale.code);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors text-start touch-target ${
                        isActive
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'text-foreground hover:bg-muted/60'
                      }`}
                    >
                      <span className="text-base leading-none">{locale.flag}</span>
                      <span className="flex-1">{locale.nativeName}</span>
                      {isActive && <Check className="h-3.5 w-3.5 text-primary" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}