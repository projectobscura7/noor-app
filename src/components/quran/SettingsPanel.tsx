'use client';

import { useState } from 'react';
import { Settings, Type, Languages, Mic, Sun, Moon, RotateCcw, BookOpen, Eye, Palette, X, Download, ArrowLeft, ArrowRight, Headphones, ExternalLink, Repeat, Volume2, Gauge, ChevronDown } from 'lucide-react';
import { Card, CardButton } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Badge } from '@/components/ui/badge';
import { useTheme } from 'next-themes';
import { useQuranStore } from '@/stores/useQuranStore';
import { reciters, wordByWordOptions, getLangFlag, translationOptions } from '@/data/surahs';
import { useT } from '@/lib/i18n';
import { ReciterPicker } from '@/components/quran/ReciterPicker';

const READING_MODES = [
  { value: 'both' as const,        key: 'quran.readingModeBoth' },
  { value: 'mushaf' as const,      key: 'quran.readingModeArabic' },
  { value: 'translation' as const, key: 'quran.readingModeTranslation' },
  { value: 'classic' as const,     key: 'quran.readingModeClassic' },
];

const REPEAT_MODES = [
  { value: 'off' as const,   key: 'quran.repeatOff' },
  { value: 'each' as const,  key: 'quran.repeatEachAyah' },
  { value: 'range' as const, key: 'quran.repeatRange' },
];

const REPEAT_COUNTS = [1, 2, 3, 5, 10];
const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5];

export default function SettingsPanel() {
  const { settings, updateSettings, setCurrentView } = useQuranStore();
  const { theme, setTheme } = useTheme();
  const t = useT();
  const [showAddTranslation, setShowAddTranslation] = useState(false);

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
      repeatMode: 'off',
      repeatCount: 3,
      playbackSpeed: 1,
      audioVolume: 80,
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-900 px-4 pt-6 lg:pt-4 pb-6 lg:pb-5 text-white rounded-b-3xl relative overflow-hidden">
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none" />
        <div className="max-w-3xl lg:max-w-4xl mx-auto relative z-10">
          <div className="flex items-center gap-3 mb-1">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold">{t('quran.settings')}</h1>
              <p className="text-emerald-100 text-sm sm:text-base">{t('quran.customization')}</p>
            </div>
            <span className="text-2xl sm:text-3xl font-bold font-arabic text-white/30 ml-auto" dir="rtl">{t('quran.quranSettings')}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div className="max-w-3xl lg:max-w-4xl mx-auto space-y-4">

          {/* ── Navigation link cards (top — above dropdowns to prevent ghost clicks) ── */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
            <CardButton
              className="p-4 border-border/50 lg:col-span-2 cursor-pointer hover:border-emerald-500/30 transition-colors group"
              onClick={() => window.dispatchEvent(new Event('noorNavigateSettings'))}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                    <ExternalLink className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-2">{t('quran.appSettings')}<Settings className="h-3.5 w-3.5 text-emerald-500" /></h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.appSettingsDesc')}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
              </div>
            </CardButton>
            <CardButton
              className="p-4 border-border/50 lg:col-span-2 cursor-pointer hover:border-emerald-500/30 transition-colors group"
              onClick={() => setCurrentView('download-center')}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 flex items-center justify-center">
                    <Download className="h-5 w-5 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-2">{t('quran.downloadCenter')}<Headphones className="h-3.5 w-3.5 text-emerald-500" /></h3>
                    <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.downloadCenterDesc')}</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-muted-foreground/40 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
              </div>
            </CardButton>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

          {/* Reading Mode */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <BookOpen className="h-4 w-4 text-emerald-600" />
              <h3 className="font-semibold text-sm">{t('quran.readingMode')}</h3>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {READING_MODES.map((mode) => (
                <Button
                  key={mode.value}
                  variant={settings.readingMode === mode.value ? 'default' : 'outline'}
                  size="sm"
                  className={`text-xs h-9 ${
                    settings.readingMode === mode.value
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : ''
                  }`}
                  onClick={() => updateSettings({ readingMode: mode.value })}
                >
                  {t(mode.key)}
                </Button>
              ))}
            </div>
          </Card>

          {/* Font Sizes */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-4">
              <Type className="h-4 w-4 text-emerald-600" />
              <h3 className="font-semibold text-sm">{t('quran.fontSize')}</h3>
            </div>
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs text-muted-foreground">{t('quran.arabicText')}</Label>
                  <Badge variant="secondary" className="text-[10px] h-5">{settings.arabicFontSize}px</Badge>
                </div>
                <Slider
                  value={[settings.arabicFontSize]}
                  min={18}
                  max={48}
                  step={1}
                  onValueChange={([v]) => updateSettings({ arabicFontSize: v })}
                />
                <p className="text-center mt-2 text-foreground/70 font-arabic" dir="rtl"
                  style={{ fontSize: `${Math.min(settings.arabicFontSize, 36)}px` }}>
                  بِسْمِ ٱللَّهِ
                </p>
              </div>
              <Separator />
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs text-muted-foreground">{t('quran.translationText')}</Label>
                  <Badge variant="secondary" className="text-[10px] h-5">{settings.translationFontSize}px</Badge>
                </div>
                <Slider
                  value={[settings.translationFontSize]}
                  min={12}
                  max={24}
                  step={1}
                  onValueChange={([v]) => updateSettings({ translationFontSize: v })}
                />
                <p className="text-center mt-2 text-muted-foreground"
                  style={{ fontSize: `${settings.translationFontSize}px` }}>
                  {t('quran.previewBismillah')}
                </p>
              </div>
            </div>
          </Card>

          {/* Translations */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <Languages className="h-4 w-4 text-emerald-600" />
              <h3 className="font-semibold text-sm">{t('quran.activeTranslations')}</h3>
            </div>
            <div className="space-y-2">
              {settings.selectedTranslations.map((tid, i) => {
                const opt = translationOptions.find(o => o.id === tid);
                return (
                  <div key={tid} className="flex items-center gap-2 text-sm">
                    <span className="text-base">{opt ? getLangFlag(opt.language) : '🌐'}</span>
                    <span className="text-neutral-700 dark:text-neutral-300 flex-1 truncate">{opt?.name || tid}</span>
                    {settings.selectedTranslations.length > 1 && (
                      <button
                        className="text-neutral-400 hover:text-red-500 transition-colors"
                        onClick={() => updateSettings({ selectedTranslations: settings.selectedTranslations.filter((_, j) => j !== i) })}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {settings.selectedTranslations.length < 5 && (
              <div className="mt-3">
                {!showAddTranslation ? (
                  <Button variant="outline" size="sm" className="w-full text-xs h-8" onClick={(e) => { e.stopPropagation(); setShowAddTranslation(true); }}>
                    <Languages className="h-3.5 w-3.5 mr-1.5" /> {t('quran.addTranslation')}
                  </Button>
                ) : (
                  <div className="border border-border rounded-lg p-2 space-y-1 max-h-48 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                    {translationOptions.filter(tr => !settings.selectedTranslations.includes(tr.id)).map(tr => (
                      <button
                        key={tr.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          updateSettings({ selectedTranslations: [...settings.selectedTranslations, tr.id] });
                          setShowAddTranslation(false);
                        }}
                        className="w-full flex items-center gap-2.5 p-2 rounded-md text-left text-xs hover:bg-muted transition-colors"
                      >
                        <span className="text-sm">{getLangFlag(tr.language)}</span>
                        <span className="flex-1 font-medium">{tr.name}</span>
                        <span className="text-muted-foreground">({tr.language})</span>
                      </button>
                    ))}
                    <button onClick={(e) => { e.stopPropagation(); setShowAddTranslation(false); }} className="w-full text-[10px] text-muted-foreground hover:text-foreground py-1">
                      {t('common.cancel')}
                    </button>
                  </div>
                )}
              </div>
            )}
            <p className="text-[11px] text-muted-foreground mt-2">
              {settings.selectedTranslations.length}/5 {t('quran.translations')}
            </p>
            <Separator className="my-3" />
            <div className="flex items-center justify-between">
              <Label className="text-xs text-muted-foreground">{t('quran.showTranslations')}</Label>
              <Switch checked={settings.showTranslations} onCheckedChange={(v) => updateSettings({ showTranslations: v })} />
            </div>
          </Card>

          {/* Reciter */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <Mic className="h-4 w-4 text-purple-600" />
              <h3 className="font-semibold text-sm">{t('quran.audioReciter')}</h3>
            </div>
            <ReciterPicker variant="full" />
          </Card>

          {/* Repeat Controls */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <Repeat className="h-4 w-4 text-amber-500" />
              <h3 className="font-semibold text-sm">{t('quran.repeatSettings')}</h3>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {REPEAT_MODES.map(({ value, key }) => (
                <button
                  key={value}
                  onClick={() => updateSettings({ repeatMode: value })}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all ${
                    settings.repeatMode === value
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {t(key)}
                </button>
              ))}
            </div>
            {settings.repeatMode !== 'off' && (
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground">×</span>
                {REPEAT_COUNTS.map(n => (
                  <button
                    key={n}
                    onClick={() => updateSettings({ repeatCount: n })}
                    className={`w-7 h-6 rounded-md text-[11px] font-semibold transition-all ${
                      settings.repeatCount === n
                        ? 'bg-emerald-600 text-white'
                        : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <span className="text-[10px] text-muted-foreground">{t('quran.repeatTimes')}</span>
              </div>
            )}
          </Card>

          {/* Playback Speed */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              <Gauge className="h-4 w-4 text-emerald-600" />
              <h3 className="font-semibold text-sm">{t('quran.playbackSpeed')}</h3>
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {SPEED_OPTIONS.map(speed => (
                <button
                  key={speed}
                  onClick={() => updateSettings({ playbackSpeed: speed })}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-medium transition-all ${
                    (settings.playbackSpeed || 1) === speed
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                  }`}
                >
                  {speed === 1 ? '1×' : `${speed}×`}
                </button>
              ))}
            </div>
          </Card>

          {/* Audio Volume */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-4">
              <Volume2 className="h-4 w-4 text-emerald-600" />
              <h3 className="font-semibold text-sm">{t('quran.audioVolume')}</h3>
            </div>
            <div className="flex items-center gap-3">
              <Slider
                value={[settings.audioVolume ?? 80]}
                min={0}
                max={100}
                step={5}
                onValueChange={([v]) => updateSettings({ audioVolume: v })}
                className="flex-1"
              />
              <Badge variant="secondary" className="text-[10px] h-5 w-10 justify-center">{settings.audioVolume ?? 80}%</Badge>
            </div>
          </Card>

          {/* Theme */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-3">
              {theme === 'dark' ? <Moon className="h-4 w-4 text-emerald-600" /> : <Sun className="h-4 w-4 text-emerald-600" />}
              <h3 className="font-semibold text-sm">{t('quran.appearance')}</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={theme !== 'dark' ? 'default' : 'outline'}
                size="sm"
                className={`text-xs h-9 ${theme !== 'dark' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}`}
                onClick={() => setTheme('light')}
              >
                <Sun className="h-3.5 w-3.5 mr-1.5" /> {t('quran.light')}
              </Button>
              <Button
                variant={theme === 'dark' ? 'default' : 'outline'}
                size="sm"
                className={`text-xs h-9 ${theme === 'dark' ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}`}
                onClick={() => setTheme('dark')}
              >
                <Moon className="h-3.5 w-3.5 mr-1.5" /> {t('quran.dark')}
              </Button>
            </div>
          </Card>

          {/* Word-by-Word */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-emerald-600" />
                <div>
                  <h3 className="font-semibold text-sm">{t('quran.wordByWord')}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.wordByWordDesc')}</p>
                </div>
              </div>
              <Switch checked={settings.showWordByWord} onCheckedChange={(v) => updateSettings({ showWordByWord: v })} />
            </div>
            {settings.showWordByWord && (
              <div className="mt-3">
                <Label className="text-xs text-muted-foreground mb-1.5 block">{t('quran.wordByWordLang')}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {wordByWordOptions.map(w => (
                    <button
                      key={w.id}
                      onClick={() => updateSettings({ selectedWordByWordLang: w.id })}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-all ${
                        (settings.selectedWordByWordLang || wordByWordOptions[0]?.id) === w.id
                          ? 'bg-emerald-600 text-white'
                          : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                      }`}
                    >
                      {w.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Tajweed Colors */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4 text-emerald-600" />
                <div>
                  <h3 className="font-semibold text-sm">{t('quran.tajweedColors')}</h3>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.tajweedColorsDesc')}</p>
                </div>
              </div>
              <Switch checked={settings.showTajweed} onCheckedChange={(v) => updateSettings({ showTajweed: v })} />
            </div>
          </Card>

          {/* Auto-scroll */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm">{t('quran.autoScrollAudio')}</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">{t('quran.autoScrollAudioDesc')}</p>
              </div>
              <Switch checked={settings.autoScroll} onCheckedChange={(v) => updateSettings({ autoScroll: v })} />
            </div>
          </Card>
          </div>

          {/* About */}
          <Card className="p-4 border-border/50">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-lg">📖</div>
              <div>
                <h3 className="font-semibold text-sm">{t('quran.aboutQuranApp')}</h3>
                <p className="text-[10px] text-muted-foreground">{t('quran.version')}</p>
              </div>
            </div>
            <p className="text-[11px] text-muted-foreground leading-relaxed mt-2">{t('quran.aboutDesc')}</p>
          </Card>

          {/* Reset */}
          <Button
            variant="outline"
            className="w-full mt-2 mb-4 text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
            onClick={resetDefaults}
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            {t('quran.resetDefaults')}
          </Button>
        </div>
      </div>
    </div>
  );
}
