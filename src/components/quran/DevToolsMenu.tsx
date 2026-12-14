'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  X, SlidersHorizontal, BookOpen, Type, Eye, Palette, Languages,
  Sun, Moon, Mic, Target, Check, ChevronRight, Info, Wrench, Sparkles,
  RotateCcw, ChevronDown, ChevronUp, Volume2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { useTheme } from 'next-themes';
import { useQuranStore } from '@/stores/useQuranStore';
import { useDevToolsStore } from '@/stores/useDevToolsStore';
import { translationOptions, reciters, getSurahByNumber, getLangFlag } from '@/data/surahs';
import { toast } from 'sonner';
import { ReciterPicker } from '@/components/quran/ReciterPicker';
import { useT } from '@/lib/i18n';

/* ═══════════════════════════════════════════
   Section Header — reusable label row
   ═══════════════════════════════════════════ */
function SectionHeader({ icon: Icon, label, color = 'text-emerald-600 dark:text-emerald-400' }: {
  icon: typeof BookOpen;
  label: string;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-2 mt-1">
      <Icon className={`h-3.5 w-3.5 ${color}`} />
      <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{label}</span>
    </div>
  );
}

/* ═══════════════════════════════════════════
   Toggle Row — label + switch
   ═══════════════════════════════════════════ */
function ToggleRow({ label, description, checked, onCheckedChange }: {
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between py-1.5">
      <div className="flex-1 min-w-0 mr-3">
        <p className="text-xs font-medium text-foreground">{label}</p>
        {description && <p className="text-[10px] text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  );
}

/* ═══════════════════════════════════════════
   SURAH SETTINGS (Sub / Page-specific)
   ═══════════════════════════════════════════ */
function SurahSettings({ onOpenGlobal }: { onOpenGlobal: () => void }) {
  const { settings, updateSettings, currentSurah, markVerseRead, markTodayRead, setCurrentView } = useQuranStore();
  const t = useT();
  const [showTransList, setShowTransList] = useState(false);
  const [showAddTrans, setShowAddTrans] = useState(false);
  const surahInfo = getSurahByNumber(currentSurah);

  const markAllRead = useCallback(() => {
    if (!surahInfo) return;
    for (let i = 1; i <= surahInfo.numberOfAyahs; i++) {
      markVerseRead(currentSurah, i);
    }
    markTodayRead();
    toast(t('quran.toastAllMarkedRead'));
  }, [surahInfo, currentSurah, markVerseRead, markTodayRead]);

  const openSurahInfo = useCallback(() => {
    // Dispatch a custom event that ReaderView listens for
    document.dispatchEvent(new CustomEvent('openSurahInfo'));
    useDevToolsStore.getState().close();
  }, []);

  return (
    <div className="space-y-3">
      {/* ── Display ── */}
      <SectionHeader icon={BookOpen} label={t('quran.displaySection')} color="text-cyan-600 dark:text-cyan-400" />

      {/* Reading Mode */}
      <div className="space-y-2">
        <Label className="text-[10px] text-muted-foreground">{t('quran.readingMode')}</Label>
        <div className="grid grid-cols-4 gap-1.5">
          {([
            { value: 'both', label: t('quran.readingModeBoth'), icon: '📖+🌍' },
            { value: 'mushaf', label: t('quran.readingModeArabic'), icon: '📖' },
            { value: 'translation', label: t('quran.readingModeTranslation'), icon: '🌍' },
            { value: 'classic', label: t('quran.readingModeClassic'), icon: '📕' },
          ] as const).map((mode) => (
            <button
              key={mode.value}
              onClick={() => updateSettings({ readingMode: mode.value })}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all duration-150 flex items-center justify-center gap-1 ${
                settings.readingMode === mode.value
                  ? 'bg-cyan-600 text-white shadow-sm shadow-cyan-600/20'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              <span className="text-xs">{mode.icon}</span>
              {mode.label}
            </button>
          ))}
        </div>
      </div>

      <ToggleRow
        label={t('quran.showTranslations')}
        checked={settings.showTranslations}
        onCheckedChange={(v) => updateSettings({ showTranslations: v })}
      />

      <Separator className="!my-2" />

      {/* ── Typography ── */}
      <SectionHeader icon={Type} label={t('quran.typographySection')} color="text-violet-600 dark:text-violet-400" />

      <div className="space-y-3">
        {/* Arabic Font Size */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <Label className="text-[10px] text-muted-foreground">{t('quran.arabicText')}</Label>
            <Badge variant="secondary" className="text-[9px] h-4 px-1.5">{settings.arabicFontSize}px</Badge>
          </div>
          <Slider
            value={[settings.arabicFontSize]}
            min={18}
            max={48}
            step={1}
            onValueChange={([v]) => updateSettings({ arabicFontSize: v })}
            className="py-1"
          />
          <p
            className="text-center mt-1 text-foreground/60 font-arabic"
            dir="rtl"
            style={{ fontSize: `${Math.min(settings.arabicFontSize, 32)}px` }}
          >
            بِسْمِ ٱللَّهِ
          </p>
        </div>

        {/* Translation Font Size */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <Label className="text-[10px] text-muted-foreground">{t('quran.translationText')}</Label>
            <Badge variant="secondary" className="text-[9px] h-4 px-1.5">{settings.translationFontSize}px</Badge>
          </div>
          <Slider
            value={[settings.translationFontSize]}
            min={12}
            max={24}
            step={1}
            onValueChange={([v]) => updateSettings({ translationFontSize: v })}
            className="py-1"
          />
        </div>
      </div>

      <Separator className="!my-2" />

      {/* ── Features ── */}
      <SectionHeader icon={Sparkles} label={t('quran.featuresSection')} color="text-amber-600 dark:text-amber-400" />

      <ToggleRow
        label={t('quran.wordByWord')}
        description={t('quran.wordByWordDesc')}
        checked={settings.showWordByWord}
        onCheckedChange={(v) => updateSettings({ showWordByWord: v })}
      />

      <ToggleRow
        label={t('quran.tajweedColors')}
        description={t('quran.tajweedColorsDesc')}
        checked={settings.showTajweed}
        onCheckedChange={(v) => updateSettings({ showTajweed: v })}
      />

      <Separator className="!my-2" />

      {/* ── Translations ── */}
      <SectionHeader icon={Languages} label={t('quran.translations')} color="text-rose-600 dark:text-rose-400" />

      <div>
        <button
          onClick={() => setShowTransList(!showTransList)}
          className="w-full flex items-center justify-between py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          <span>{t('quran.activeTranslationsMax', { count: settings.selectedTranslations.length })}</span>
          {showTransList ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <AnimatePresence>
          {showTransList && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="overflow-hidden"
            >
              <div className="space-y-0.5 pb-2">
                {settings.selectedTranslations.map((tid) => {
                  const opt = translationOptions.find(o => o.id === tid);
                  return (
                    <div key={tid} className="flex items-center gap-2 py-1.5 px-1 rounded-lg hover:bg-muted/40 group">
                      <span className="text-sm flex-shrink-0">{opt ? getLangFlag(opt.language) : '🌐'}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-medium truncate">{opt?.name || tid}</p>
                        <p className="text-[9px] text-muted-foreground truncate">
                          {opt?.language}{opt?.author ? ` · ${opt.author}` : ''}
                        </p>
                      </div>
                      {settings.selectedTranslations.length > 1 && (
                        <button
                          onClick={() => updateSettings({
                            selectedTranslations: settings.selectedTranslations.filter(id => id !== tid),
                          })}
                          className="w-5 h-5 rounded flex items-center justify-center text-muted-foreground/40 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 opacity-0 group-hover:opacity-100 transition-all"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {settings.selectedTranslations.length < 5 && (
                  <div className="pt-1">
                    {!showAddTrans ? (
                      <button onClick={(e: React.MouseEvent) => { e.stopPropagation(); setShowAddTrans(true); }}
                        className="w-full h-8 text-[11px] border border-dashed rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-muted-foreground/50 transition-colors">
                        {t('quran.addTranslation')}
                      </button>
                    ) : (
                      <div className="border rounded-md p-1.5 space-y-0.5 max-h-40 overflow-y-auto" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
                        {translationOptions.filter(t => !settings.selectedTranslations.includes(t.id)).map(t => (
                          <button key={t.id} onClick={(e: React.MouseEvent) => { e.stopPropagation(); updateSettings({ selectedTranslations: [...settings.selectedTranslations, t.id] }); setShowAddTrans(false); }}
                            className="w-full flex items-center gap-1.5 py-1.5 px-1.5 rounded text-[11px] text-start hover:bg-muted/60 transition-colors">
                            <span className="text-sm">{getLangFlag(t.language)}</span>
                            <span className="flex-1 font-medium truncate">{t.name}</span>
                            <span className="text-muted-foreground">({t.language})</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Separator className="!my-2" />

      {/* ── Audio Reciter ── */}
      <SectionHeader icon={Volume2} label={t('quran.audioReciter')} color="text-purple-600 dark:text-purple-400" />
      <ReciterPicker variant="compact" />

      <Separator className="!my-2" />

      {/* ── Actions ── */}
      <SectionHeader icon={Wrench} label={t('quran.actionsSection')} color="text-slate-600 dark:text-slate-400" />

      <div className="space-y-1.5">
        <button
          onClick={markAllRead}
          className="w-full flex items-center gap-2 py-2 px-2.5 rounded-lg text-xs text-start hover:bg-muted/60 transition-colors group"
        >
          <div className="w-6 h-6 rounded-md bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
            <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
          </div>
          <span className="font-medium">{t('quran.markAllVersesRead')}</span>
        </button>

        <button
          onClick={openSurahInfo}
          className="w-full flex items-center gap-2 py-2 px-2.5 rounded-lg text-xs text-start hover:bg-muted/60 transition-colors group"
        >
          <div className="w-6 h-6 rounded-md bg-sky-100 dark:bg-sky-900/30 flex items-center justify-center flex-shrink-0">
            <Info className="h-3 w-3 text-sky-600 dark:text-sky-400" />
          </div>
          <span className="font-medium">{t('a11y.surahInfo')}</span>
        </button>
      </div>

    </div>
  );
}

/* ═══════════════════════════════════════════
   GLOBAL SETTINGS (Main)
   ═══════════════════════════════════════════ */
function GlobalSettings({ onOpenReader }: { onOpenReader: () => void }) {
  const { settings, updateSettings, setCurrentView, currentView, dailyGoal, setDailyGoal } = useQuranStore();
  const t = useT();
  const { theme, setTheme } = useTheme();
  const [showTransAdd, setShowTransAdd] = useState(false);

  const resetDefaults = () => {
    updateSettings({
      arabicFontSize: 28,
      translationFontSize: 16,
      selectedTranslations: ['en.sahih'],
      selectedReciter: 'ar.alafasy',
      showTranslations: true,
      showWordByWord: false,
      autoScroll: false,
      readingMode: 'both',
      showTajweed: false,
    });
    setDailyGoal(10);
    toast(t('quran.toastSettingsReset'));
  };

  return (
    <div className="space-y-3">
      {/* ── Appearance ── */}
      <SectionHeader icon={Sun} label={t('quran.appearance')} />

      <div className="grid grid-cols-2 gap-1.5">
        {([
          { value: 'light', label: t('quran.light'), icon: Sun },
          { value: 'dark', label: t('quran.dark'), icon: Moon },
        ] as const).map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            onClick={() => setTheme(value)}
            className={`py-2 px-3 rounded-lg text-[11px] font-medium transition-all duration-150 flex items-center justify-center gap-1.5 ${
              theme === value
                ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/20'
                : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <Separator className="!my-2" />

      {/* ── Audio ── */}
      <SectionHeader icon={Volume2} label={t('quran.audio')} color="text-purple-600 dark:text-purple-400" />

      <ReciterPicker variant="compact" />

      <ToggleRow
        label={t('quran.autoScrollAudio')}
        description={t('quran.autoScrollAudioDesc')}
        checked={settings.autoScroll}
        onCheckedChange={(v) => updateSettings({ autoScroll: v })}
      />

      <Separator className="!my-2" />

      {/* ── Reading ── */}
      <SectionHeader icon={Target} label={t('quran.readingSection')} color="text-amber-600 dark:text-amber-400" />

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="text-[10px] text-muted-foreground">{t('quran.dailyGoal')}</Label>
          <Badge variant="secondary" className="text-[9px] h-4 px-1.5">{t('quran.dailyGoalVerses', { count: dailyGoal })}</Badge>
        </div>
        <Slider
          value={[dailyGoal]}
          min={1}
          max={50}
          step={1}
          onValueChange={([v]) => setDailyGoal(v)}
          className="py-1"
        />
        <div className="flex justify-between text-[9px] text-muted-foreground/60">
          <span>1</span>
          <span>25</span>
          <span>50</span>
        </div>
      </div>

      <ToggleRow
        label={t('quran.tajweedColors')}
        description={t('quran.tajweedColorsDesc')}
        checked={settings.showTajweed}
        onCheckedChange={(v) => updateSettings({ showTajweed: v })}
      />

      <ToggleRow
        label={t('quran.wordByWord')}
        description={t('quran.wordByWordDesc')}
        checked={settings.showWordByWord}
        onCheckedChange={(v) => updateSettings({ showWordByWord: v })}
      />

      <Separator className="!my-2" />

      {/* ── Translations ── */}
      <SectionHeader icon={Languages} label={t('quran.translations')} color="text-rose-600 dark:text-rose-400" />

      <div className="flex flex-wrap gap-1">
        {settings.selectedTranslations.map((tid) => {
          const opt = translationOptions.find(o => o.id === tid);
          return (
            <Badge
              key={tid}
              variant="secondary"
              className="text-[10px] h-6 gap-1 pl-1.5 pr-1"
            >
              <span>{opt ? getLangFlag(opt.language) : '🌐'}</span>
              <span className="max-w-[100px] truncate">{opt?.name || tid}</span>
              {settings.selectedTranslations.length > 1 && (
                <button
                  onClick={() => updateSettings({
                    selectedTranslations: settings.selectedTranslations.filter(id => id !== tid),
                  })}
                  className="ml-0.5 hover:text-red-500 transition-colors"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </Badge>
          );
        })}
        {settings.selectedTranslations.length < 5 && (
          !showTransAdd ? (
            <button onClick={(e) => { e.stopPropagation(); setShowTransAdd(true); }}
              className="h-6 w-auto min-w-[80px] text-[10px] border border-dashed rounded-md flex items-center justify-center text-muted-foreground hover:text-foreground">
              + {t('quran.translationsLibrary.add')}
            </button>
          ) : (
            <div className="border rounded-md p-1.5 space-y-0.5 max-h-40 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              {translationOptions.filter(t => !settings.selectedTranslations.includes(t.id)).map(t => (
                <button key={t.id} onClick={(e) => { e.stopPropagation(); updateSettings({ selectedTranslations: [...settings.selectedTranslations, t.id] }); setShowTransAdd(false); }}
                  className="w-full flex items-center gap-1.5 py-1.5 px-1.5 rounded text-[11px] text-start hover:bg-muted/60 transition-colors">
                  <span className="text-sm">{getLangFlag(t.language)}</span>
                  <span className="flex-1 font-medium truncate">{t.name}</span>
                </button>
              ))}
            </div>
          )
        )}
      </div>

      <Separator className="!my-2" />

      {/* ── Reset ── */}
      <button
        onClick={resetDefaults}
        className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-[11px] font-medium text-destructive/80 hover:text-destructive hover:bg-destructive/5 transition-colors"
      >
        <RotateCcw className="h-3 w-3" />
        {t('quran.resetDefaults')}
      </button>

      {/* ── Link to Full Settings ── */}
      <button
        onClick={() => { window.dispatchEvent(new Event('noorNavigateSettings')); useDevToolsStore.getState().close(); }}
        className="w-full flex items-center justify-between py-2 px-3 rounded-xl text-xs text-muted-foreground hover:text-foreground hover:bg-muted/40 transition-colors group"
      >
        <span className="font-medium">{t('quran.openFullSettings')}</span>
        <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
      </button>
    </div>
  );
}

/* ═══════════════════════════════════════════
   DEV TOOLS MENU — Main FAB + Panel
   ═══════════════════════════════════════════ */
export default function DevToolsMenu() {
  const t = useT();
  const { isOpen, close, toggle } = useDevToolsStore();
  const { currentView, setCurrentView } = useQuranStore();
  const panelRef = useRef<HTMLDivElement>(null);

  const isReader = currentView === 'reader';

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    if (isOpen) document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, close]);

  // Close on click outside panel + FAB (skip Radix portal elements)
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      // Skip clicks inside Radix Select/Portal dropdowns (they render at body level)
      if (target.closest('[data-radix-popper-content-wrapper]') || target.closest('[data-radix-select-content]')) {
        return;
      }
      if (!target.closest('[data-devtools]')) {
        close();
      }
    };
    const timer = setTimeout(() => document.addEventListener('pointerdown', handler), 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('pointerdown', handler);
    };
  }, [isOpen, close]);

  const openGlobal = useCallback(() => {
    close();
    // Small delay for the panel to close, then navigate
    setTimeout(() => setCurrentView('settings'), 200);
  }, [close, setCurrentView]);

  const openReader = useCallback(() => {
    close();
    setTimeout(() => setCurrentView('reader'), 200);
  }, [close, setCurrentView]);

  return (
    <>
      {/* ═══ FAB Button ═══ */}
      <AnimatePresence>
        {!isOpen && (
          <motion.button
            data-devtools
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 400, damping: 25 }}
            onClick={toggle}
            className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] lg:bottom-6 end-4 z-[60] w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-lg shadow-emerald-500/25 flex items-center justify-center hover:from-emerald-400 hover:to-emerald-600 transition-all duration-200 hover:scale-105 active:scale-95"
            aria-label={t('quran.openSettings')}
          >
            <SlidersHorizontal className="h-5 w-5" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* ═══ Floating Panel ═══ */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 z-[60] bg-black/20 backdrop-blur-[2px] lg:hidden"
              onClick={close}
            />

            {/* Panel */}
            <motion.div
              data-devtools
              ref={panelRef}
              initial={{ opacity: 0, y: 12, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="fixed z-[60] w-[calc(100vw-2rem)] max-w-[360px] max-h-[70dvh] bg-card border border-border/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col
                bottom-[5.5rem] left-4 right-4 mx-auto
                lg:bottom-6 lg:right-6 lg:left-auto lg:mx-0"
            >
              {/* Panel Header */}
              <div className={`flex items-center justify-between px-4 py-3 border-b border-border/30 flex-shrink-0 ${
                isReader
                  ? 'bg-gradient-to-r from-cyan-600/10 to-teal-600/5'
                  : 'bg-gradient-to-r from-emerald-600/10 to-teal-600/5'
              }`}>
                <div className="flex items-center gap-2.5">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-sm ${
                    isReader
                      ? 'bg-cyan-100 dark:bg-cyan-900/40 text-cyan-600 dark:text-cyan-400'
                      : 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400'
                  }`}>
                    <SlidersHorizontal className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold">
                      {isReader ? t('a11y.pageSettings') : t('quran.globalSettings')}
                    </h3>
                    <p className="text-[10px] text-muted-foreground">
                      {isReader
                        ? t('quran.customizeSurahView')
                        : t('quran.appWideConfig')}
                    </p>
                  </div>
                </div>
                <button
                  data-devtools
                  onClick={close}
                  className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-muted/60 transition-colors text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Panel Content */}
              <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-3">
                {isReader ? (
                  <SurahSettings onOpenGlobal={openGlobal} />
                ) : (
                  <GlobalSettings onOpenReader={openReader} />
                )}
              </div>

              {/* Panel Footer */}
              <div className="flex-shrink-0 px-4 py-2.5 border-t border-border/20 bg-muted/20 flex items-center justify-between">
                <span className="text-[9px] text-muted-foreground/60">
                  {isReader ? t('quran.quickPageControls') : t('quran.appliesEverywhere')}
                </span>
                {!isReader && (
                  <button
                    onClick={openReader}
                    className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
                  >
                    {t('quran.readingSettings')}
                    <ChevronRight className="h-3 w-3" />
                  </button>
                )}
                {isReader && (
                  <button
                    onClick={() => {
                      setCurrentView('settings');
                      useDevToolsStore.getState().close();
                    }}
                    className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5"
                  >
                    {t('quran.allSettings')}
                    <ChevronRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}