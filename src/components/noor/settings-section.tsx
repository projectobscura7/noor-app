'use client';

import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Settings, MapPin, Globe, Clock, Info,
  ChevronRight, RotateCcw, Check, Search, Star,
  GraduationCap, Building2, Landmark, CalendarDays, Moon, Sun, Monitor, Hand,
  BookOpen, Type, Eye, Palette, Mic, Languages, Repeat, X, Calculator,
  Download, Headphones, Loader2, Trash2, HardDrive, CircleCheck, WifiOff, Bell,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { useAppSettings } from '@/lib/app-settings';
import { LOCATION_ERROR_KEYS } from '@/lib/geolocation';
import { gregorianToHijri } from '@/lib/hijri-date';
import { useQuranStore } from '@/stores/useQuranStore';
import { useNoorStore } from '@/stores/useNoorStore';
import { type AsrMethod } from '@/lib/prayer-times';
import { usePrayerTimes } from '@/hooks/use-prayer-times';
import { toast } from 'sonner';
import { LocationPicker, type LocationResult } from '@/components/noor/location-picker';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { translationOptions, reciters, getLangFlag } from '@/data/surahs';
import { Progress } from '@/components/ui/progress';
import {
  isTranslationFullyCached, downloadTranslation,
  getCacheSize, clearCache, type DownloadProgress,
} from '@/lib/translation-cache';
import {
  downloadFullQuranAudio, getCachedSurahs, getAudioCacheSizeMB,
  deleteAllAudio, type AudioDownloadProgress,
} from '@/lib/audio-cache';
import { AudioNotDownloadableError, DownloadIncompleteError } from '@/lib/download-errors';
import { useI18nStore, LOCALES } from '@/lib/i18n';
import { useT } from '@/lib/i18n';
import { usePushReminders } from '@/hooks/use-push-reminders';
import { useFeatureFlags } from '@/hooks/use-feature-flags';

const QUIET_HOURS = Array.from({ length: 24 }, (_, hour) => hour);

const METHOD_ICONS: Record<string, React.ReactNode> = {
  mwl: <Globe className="w-4 h-4" />,
  isna: <Landmark className="w-4 h-4" />,
  egyptian: <Building2 className="w-4 h-4" />,
  umm_al_qura: <Star className="w-4 h-4" />,
  karachi: <GraduationCap className="w-4 h-4" />,
  algerian: <Building2 className="w-4 h-4" />,
  turkish: <Landmark className="w-4 h-4" />,
  tehran: <GraduationCap className="w-4 h-4" />,
  moroccan: <Building2 className="w-4 h-4" />,
  jakim: <Globe className="w-4 h-4" />,
  uiof: <Landmark className="w-4 h-4" />,
  muis: <Building2 className="w-4 h-4" />,
};

const ASR_OPTIONS: { value: AsrMethod; label: string; descriptionKey: string }[] = [
  { value: "Shafi'i", label: "Shafi'i / Maliki / Hanbali", descriptionKey: 'settings.asrShadowShafi' },
  { value: 'Hanafi', label: 'Hanafi', descriptionKey: 'settings.asrShadowHanafi' },
];

export function SettingsSection({ scrollTarget, isOnline = true }: { scrollTarget?: string | null; isOnline?: boolean }) {
  const { settings, updateSettings, resetSettings, currentMethod, prayerMethods,
    applyLocation, detecting, locationError } = useAppSettings();
  const { theme, setTheme } = useTheme();
  const [themeReady, setThemeReady] = useState(false);
  useEffect(() => { setThemeReady(true); }, []);
  const quranSettings = useQuranStore((s) => s.settings);
  const updateQuranSettings = useQuranStore((s) => s.updateSettings);
  const { locale: currentLocale, setLocale } = useI18nStore();
  const setCurrentView = useNoorStore((s) => s.setCurrentView);
  const t = useT();
  const push = usePushReminders();
  const features = useFeatureFlags();
  const { hijri: apiHijri } = usePrayerTimes();
  const todayHijriLabel = useMemo(
    () => apiHijri?.formatted ?? gregorianToHijri(new Date()).formatted,
    [apiHijri]
  );
  const [methodSearch, setMethodSearch] = useState('');
  const [showMethodList, setShowMethodList] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [showQuranSettings, setShowQuranSettings] = useState(false);
  const locationRef = useRef<HTMLDivElement>(null);
  const translationAbortRef = useRef<AbortController | null>(null);
  const audioAbortRef = useRef<AbortController | null>(null);

  // Translation download state
  const [translationCacheInfo, setTranslationCacheInfo] = useState({ entries: 0, sizeMB: '0' });
  const [cachedTranslations, setCachedTranslations] = useState<Set<string>>(new Set());
  const [translationProgress, setTranslationProgress] = useState<Record<string, DownloadProgress>>({});

  // Audio download state
  const [audioCacheSize, setAudioCacheSize] = useState(0);
  const [audioProgress, setAudioProgress] = useState<AudioDownloadProgress | null>(null);
  const [cachedSurahCount, setCachedSurahCount] = useState(0);

  useEffect(() => {
    if (scrollTarget !== 'location') return;
    setShowLocationPicker(true);
    // Wait for the shell's 150 ms view transition before scrolling.
    const timer = setTimeout(() => {
      locationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 300);
    return () => clearTimeout(timer);
  }, [scrollTarget]);

  // ── Refresh translation cache info ──────────────────────────────
  const refreshTranslationCache = useCallback(async () => {
    const cached = new Set<string>();
    for (const t of translationOptions) {
      if (isTranslationFullyCached(t.id)) cached.add(t.id);
    }
    setCachedTranslations(cached);
    const size = await getCacheSize();
    setTranslationCacheInfo(size);
  }, []);

  // ── Refresh audio cache info ────────────────────────────────────
  const refreshAudioCache = useCallback(async () => {
    const reciterId = quranSettings.selectedReciter;
    const [surahs_list, sizeMB] = await Promise.all([
      getCachedSurahs(reciterId),
      getAudioCacheSizeMB(reciterId),
    ]);
    setCachedSurahCount(surahs_list.length);
    setAudioCacheSize(sizeMB);
  }, [quranSettings.selectedReciter]);

  useEffect(() => {
    refreshTranslationCache();
    refreshAudioCache();
    return () => {
      translationAbortRef.current?.abort();
      audioAbortRef.current?.abort();
    };
  }, [refreshTranslationCache, refreshAudioCache]);

  // ── Download translation handler ────────────────────────────────
  const handleDownloadTranslation = useCallback(async (id: string) => {
    translationAbortRef.current?.abort();
    const controller = new AbortController();
    translationAbortRef.current = controller;
    try {
      await downloadTranslation(id, (p) => setTranslationProgress(prev => ({ ...prev, [id]: p })), controller.signal);
      await refreshTranslationCache();
      toast.success(t('quran.downloadCenterView.translationDownloaded'));
    } catch (err: unknown) {
      if (err instanceof DownloadIncompleteError) {
        await refreshTranslationCache();
        toast.error(t('quran.downloadCenterView.translationIncomplete', {
          completed: err.completed,
          total: err.total,
        }));
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.downloadCancelled'));
      } else {
        toast.error(t('quran.downloadCenterView.downloadFailed'));
      }
    }
  }, [refreshTranslationCache, t]);

  // ── Download full audio handler ─────────────────────────────────
  const handleDownloadFullAudio = useCallback(async () => {
    audioAbortRef.current?.abort();
    const controller = new AbortController();
    audioAbortRef.current = controller;
    try {
      await downloadFullQuranAudio(quranSettings.selectedReciter, (p) => setAudioProgress(p), controller.signal);
      await refreshAudioCache();
      toast.success(t('quran.downloadCenterView.fullQuranDownloaded'));
    } catch (err: unknown) {
      if (err instanceof AudioNotDownloadableError) {
        toast.info(t('quran.downloadCenterView.streamingOnly'));
      } else if (err instanceof DownloadIncompleteError) {
        await refreshAudioCache();
        toast.error(t('quran.downloadCenterView.audioSourceIncomplete', { cached: err.completed }));
      } else if (err instanceof DOMException && err.name === 'AbortError') {
        toast.info(t('quran.downloadCenterView.audioDownloadCancelled'));
      } else {
        toast.error(t('quran.downloadCenterView.audioDownloadFailed'));
      }
    }
  }, [quranSettings.selectedReciter, refreshAudioCache, t]);

  // ── Sub-components (inline to avoid separate file imports) ───────
  const TranslationsDownloadList = () => (
    <div className="space-y-1.5 max-h-64 overflow-y-auto pe-1 custom-scrollbar">
      {translationOptions.map(translOpt => {
        const isCached = cachedTranslations.has(translOpt.id);
        const prog = translationProgress[translOpt.id];
        const isDownloading = prog?.isDownloading ?? false;
        const pct = prog ? Math.round(((prog.completed) / (prog.total)) * 100) : 0;

        return (
          <div key={translOpt.id} className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-muted/50 transition-colors group">
            <span className="text-sm flex-shrink-0">{getLangFlag(translOpt.language)}</span>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium truncate">{translOpt.name}</p>
              <p className="text-[10px] text-muted-foreground">{translOpt.language}{translOpt.author ? ` · ${translOpt.author}` : ''}</p>
              {isDownloading && (
                <Progress value={pct} className="h-1 mt-1.5" />
              )}
            </div>
            <div className="flex-shrink-0">
              {isCached ? (
                <Badge variant="secondary" className="text-[10px] gap-1 text-emerald-600 dark:text-emerald-400">
                  <CircleCheck className="w-3 h-3" /> {t('common.cached')}
                </Badge>
              ) : isDownloading ? (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> {pct}%
                </Badge>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-[10px] opacity-60 group-hover:opacity-100 transition-opacity touch-target"
                  onClick={() => handleDownloadTranslation(translOpt.id)}
                  disabled={!isOnline}
                >
                  {!isOnline ? <WifiOff className="w-3 h-3" /> : <Download className="w-3 h-3" />}
                </Button>
              )}
            </div>
          </div>
        );
      })}
      {translationCacheInfo.entries > 0 && (
        <button
          onClick={async () => { await clearCache(); await refreshTranslationCache(); toast.success(t('quran.translationsLibrary.cacheCleared')); }}
          className="w-full flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground hover:text-destructive py-1.5 transition-colors touch-target"
        >
          <Trash2 className="w-3 h-3" /> {t('settings.clearAll')}
        </button>
      )}
    </div>
  );

  const AudioDownloadSection = () => {
    const currentReciter = reciters.find(r => r.id === quranSettings.selectedReciter);
    const isDownloadingAudio = audioProgress?.isDownloading ?? false;
    const audioPct = audioProgress ? Math.round((audioProgress.completedSurahs / audioProgress.totalSurahs) * 100) : 0;

    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg bg-muted/40">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
            <Mic className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium truncate">{currentReciter?.name || t('settings.quranSettings')}</p>
            <p className="text-[10px] text-muted-foreground">
              {cachedSurahCount > 0
                ? `${cachedSurahCount}/114 ${t('settings.cachedSurahs')} · ${audioCacheSize.toFixed(1)} MB`
                : t('common.noResults')}
            </p>
          </div>
        </div>
{isDownloadingAudio && audioProgress && (
            <div className="space-y-1.5 px-1">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>{t('common.download')}... {audioProgress.completedSurahs}/{audioProgress.totalSurahs}</span>
                <span>{audioPct}%</span>
              </div>
              <Progress value={audioPct} className="h-1.5" />
            </div>
          )}
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 h-8 text-xs gap-1.5 touch-target"
            onClick={handleDownloadFullAudio}
            disabled={isDownloadingAudio || !isOnline}
          >
            {isDownloadingAudio
              ? <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('common.download')}...</span>
              : !isOnline
                ? <span className="flex items-center gap-1.5"><WifiOff className="w-3.5 h-3.5" /> {t('common.offline')}</span>
                : <span className="flex items-center gap-1.5"><Download className="w-3.5 h-3.5" /> {t('settings.downloadAll')} (114)</span>
            }
          </Button>
          {cachedSurahCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs gap-1.5 text-destructive hover:text-destructive touch-target"
              onClick={async () => { await deleteAllAudio(quranSettings.selectedReciter); await refreshAudioCache(); toast.success(t('settings.audioCacheCleared')); }}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
        <p className="text-[10px] text-muted-foreground text-center">
          {t('settings.quranSettingsDesc')}
        </p>
      </div>
    );
  };

  const filteredMethods = prayerMethods.filter(m =>
    m.name.toLowerCase().includes(methodSearch.toLowerCase()) ||
    m.shortName.toLowerCase().includes(methodSearch.toLowerCase()) ||
    m.id.toLowerCase().includes(methodSearch.toLowerCase())
  );

  const handleLocationSelect = useCallback((location: LocationResult) => {
    applyLocation(location.lat, location.lon, location.shortName || location.displayName);
    setShowLocationPicker(false);
    toast.success(`${t('settings.location')}: ${location.shortName}`);
  }, [applyLocation, t]);

  const handleReset = () => {
    resetSettings();
    toast.success(t('settings.resetSettings'));
  };

  const item = (i: number) => ({
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: 0.04 * i },
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <motion.div {...item(0)}>
        <h2 className="text-xl font-bold">{t('settings.title')}</h2>
        <p className="text-xs text-muted-foreground">{t('settings.prayerCalculation')}</p>
      </motion.div>

      {/* ── Calculation Method ─────────────────────────────── */}
      <motion.div {...item(1)}>
        <Card className="overflow-hidden">
          <button
            onClick={() => setShowMethodList(!showMethodList)}
            className="w-full text-start"
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  <Settings className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{t('settings.calculationMethod')}</p>
                  <p className="text-xs text-muted-foreground">
                    {currentMethod?.shortName || 'MWL'}
                  </p>
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showMethodList ? 'rotate-90' : ''}`} />
            </CardContent>
          </button>

          {showMethodList && (
            <div className="border-t border-border px-4 py-3 bg-muted/20 space-y-3">
              <div className="relative">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  placeholder={t('common.search')}
                  value={methodSearch}
                  onChange={(e) => setMethodSearch(e.target.value)}
                  className="ps-9 h-9 text-sm"
                />
              </div>

              <div className="max-h-[320px] overflow-y-auto space-y-1.5 pe-1">
                {filteredMethods.map((method) => {
                  const isSelected = settings.methodId === method.id;
                  return (
                    <button
                      key={method.id}
                      onClick={() => {
                        updateSettings({ methodId: method.id });
                        toast.success(`${t('settings.calculationMethod')}: ${method.shortName}`);
                      }}
                      className={`w-full text-start rounded-lg p-3 transition-colors border ${
                        isSelected
                          ? 'bg-primary/5 border-primary/30'
                          : 'border-transparent hover:bg-muted'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center mt-0.5 shrink-0 ${
                            isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                          }`}>
                            {METHOD_ICONS[method.id] || <Globe className="w-3.5 h-3.5" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium leading-tight">{method.name}</p>
                            <p className="text-[11px] text-muted-foreground mt-0.5">{method.description}</p>
                            <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                              <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-medium">
                                {t('settings.fajrAngleBadge', { angle: method.fajrAngle })}
                              </Badge>
                              {method.ishaAngle !== null ? (
                                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-medium">
                                  {t('settings.ishaAngleBadge', { angle: method.ishaAngle })}
                                </Badge>
                              ) : (
                                <Badge variant="secondary" className="text-[9px] px-1.5 py-0 font-medium">
                                  {t('settings.ishaMinutesBadge', { minutes: method.ishaMinutes ?? 0 })}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-4 h-4 text-primary shrink-0 mt-1" />}
                      </div>
                    </button>
                  );
                })}
                {filteredMethods.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-4">{t('common.noResults')}</p>
                )}
              </div>
            </div>
          )}
        </Card>
      </motion.div>

      {/* ── Asr Method ──────────────────────────────────────── */}
      <motion.div {...item(2)}>
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">{t('settings.asrMethod')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.asrMethodDesc')}</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {ASR_OPTIONS.map((opt) => {
              const isSelected = settings.asrMethod === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => {
                    updateSettings({ asrMethod: opt.value });
                    toast.success(t('settings.asrChanged', { method: opt.label }));
                  }}
                  className={`rounded-xl p-3 border text-start transition-colors ${
                    isSelected
                      ? 'bg-amber-500/5 border-amber-500/30'
                      : 'border-transparent bg-muted/50 hover:bg-muted'
                  }`}
                >
                  <p className={`text-xs font-semibold ${isSelected ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                    {opt.label}
                  </p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{t(opt.descriptionKey)}</p>
                </button>
              );
            })}
          </div>
        </Card>
      </motion.div>

      {/* ── Location ────────────────────────────────────────── */}
      <motion.div {...item(3)} ref={locationRef}>
        <Card className="overflow-hidden">
          <button
            onClick={() => setShowLocationPicker(!showLocationPicker)}
            className="w-full text-start"
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-500/10 flex items-center justify-center text-sky-600 dark:text-sky-400">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{t('settings.location')}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {settings.locationName} ({settings.latitude.toFixed(2)}°, {settings.longitude.toFixed(2)}°)
                  </p>
                  {detecting ? (
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t('home.detectingLocation')}</p>
                  ) : !settings.locationDetected ? (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">{t('location.defaultTitle')}</p>
                  ) : locationError ? (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 mt-0.5">
                      {t(LOCATION_ERROR_KEYS[locationError])}
                    </p>
                  ) : null}
                </div>
              </div>
              <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform shrink-0 ${showLocationPicker ? 'rotate-90' : ''}`} />
            </CardContent>
          </button>

          {showLocationPicker && (
            <div className="border-t border-border px-4 py-3 bg-muted/20">
              <LocationPicker
                latitude={settings.latitude}
                longitude={settings.longitude}
                locationName={settings.locationName}
                onLocationSelect={handleLocationSelect}
                onCancel={() => setShowLocationPicker(false)}
                isOnline={isOnline}
              />
            </div>
          )}
        </Card>
      </motion.div>

      {/* ── Islamic Calendar shortcut ────────────────────────── */}
      <motion.div {...item(3.6)}>
        <Card className="overflow-hidden">
          <button
            onClick={() => setCurrentView('calendar')}
            className="w-full text-start"
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-sm">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t('calendar.title')}</p>
                  <p className="text-xs text-muted-foreground truncate">{todayHijriLabel}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </CardContent>
          </button>
        </Card>
      </motion.div>

      {/* ── Dhikr shortcut ───────────────────────────────────── */}
      <motion.div {...item(3.7)}>
        <Card className="overflow-hidden">
          <button
            onClick={() => setCurrentView('dhikr')}
            className="w-full text-start"
          >
            <CardContent className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-white shadow-sm">
                  <Hand className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t('nav.dhikr')}</p>
                  <p className="text-xs text-muted-foreground truncate">{t('settings.dhikrDesc')}</p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
            </CardContent>
          </button>
        </Card>
      </motion.div>

      {/* ── Notifications ───────────────────────────────────── */}
      {features.push_reminders && (
      <motion.div {...item(3.6)}>
        <Card className="border-border/60">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-sky-500/15 to-sky-500/5 flex items-center justify-center">
                  <Bell className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{t('settings.notifications')}</h3>
                  <p className="text-[10px] text-muted-foreground">{t('settings.notificationsDesc')}</p>
                </div>
              </div>
              <Switch
                checked={push.subscribed}
                disabled={!push.supported || !push.configured || push.busy}
                onCheckedChange={(checked) => {
                  void (checked ? push.enable() : push.disable());
                }}
                aria-label={t('settings.notifications')}
              />
            </div>
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              {!push.supported
                ? t('settings.pushUnsupported')
                : !push.configured
                ? t('settings.pushUnavailable')
                : push.permission === 'denied'
                ? t('settings.pushBlocked')
                : push.subscribed
                ? t('settings.pushOnDesc')
                : t('settings.pushOffDesc')}
            </p>
            {push.subscribed && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-[11px]">{t('settings.quietStart')}</Label>
                    <Select
                      value={String(push.quietStart)}
                      onValueChange={(value) => push.setQuietHours(Number(value), push.quietEnd)}
                    >
                      <SelectTrigger className="mt-1 h-9" aria-label={t('settings.quietStart')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUIET_HOURS.map((hour) => (
                          <SelectItem key={hour} value={String(hour)}>
                            {String(hour).padStart(2, '0')}:00
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-[11px]">{t('settings.quietEnd')}</Label>
                    <Select
                      value={String(push.quietEnd)}
                      onValueChange={(value) => push.setQuietHours(push.quietStart, Number(value))}
                    >
                      <SelectTrigger className="mt-1 h-9" aria-label={t('settings.quietEnd')}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {QUIET_HOURS.map((hour) => (
                          <SelectItem key={hour} value={String(hour)}>
                            {String(hour).padStart(2, '0')}:00
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground">{t('settings.quietHoursDesc')}</p>
                <div className="space-y-1.5">
                  <Label className="text-[11px]">{t('settings.reminderPrayers')}</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map((prayer) => {
                      const active = push.enabledPrayers.includes(prayer);
                      return (
                        <button
                          key={prayer}
                          type="button"
                          aria-pressed={active}
                          onClick={() => push.togglePrayer(prayer, !active)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'border-border bg-muted/40 text-muted-foreground'
                          }`}
                        >
                          {t(`prayer.names.${prayer}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <Separator />
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <Label className="text-[11px]">{t('settings.planReminder')}</Label>
                      <p className="text-[10px] text-muted-foreground">
                        {t('settings.planReminderDesc')}
                      </p>
                    </div>
                    <Switch
                      checked={push.planReminderEnabled}
                      onCheckedChange={(checked) =>
                        push.setPlanReminder(checked, push.planReminderHour)
                      }
                      aria-label={t('settings.planReminder')}
                    />
                  </div>
                  {push.planReminderEnabled && (
                    <div>
                      <Label className="text-[11px]">{t('settings.planReminderAt')}</Label>
                      <Select
                        value={String(push.planReminderHour)}
                        onValueChange={(value) => push.setPlanReminder(true, Number(value))}
                      >
                        <SelectTrigger
                          className="mt-1 h-9"
                          aria-label={t('settings.planReminderAt')}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {QUIET_HOURS.map((hour) => (
                            <SelectItem key={hour} value={String(hour)}>
                              {String(hour).padStart(2, '0')}:00
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </motion.div>
      )}

      {/* ── Language ────────────────────────────────────────── */}
      <motion.div {...item(3.5)}>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" />
              {t('settings.appLanguage')}
            </CardTitle>
            <p className="text-xs text-muted-foreground">{t('settings.appLanguageDesc')}</p>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {LOCALES.map((locale) => {
                const isActive = currentLocale === locale.code;
                return (
                  <button
                    key={locale.code}
                    onClick={() => setLocale(locale.code)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-all border ${
                      isActive
                        ? 'bg-primary/10 border-primary text-primary shadow-sm'
                        : 'bg-muted/50 border-transparent text-muted-foreground hover:bg-muted hover:text-foreground'
                    }`}
                  >
                    <span className="text-base">{locale.flag}</span>
                    <span>{locale.nativeName}</span>
                    {isActive && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Appearance ──────────────────────────────────────── */}
      <motion.div {...item(4)}>
        <Card className="p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-600 dark:text-purple-400">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold">{t('settings.appearance')}</p>
              <p className="text-xs text-muted-foreground">{t('settings.fontScale')}</p>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{t('settings.showHijri')}</p>
                <p className="text-[11px] text-muted-foreground">{t('settings.hijriDate')}</p>
              </div>
              <Switch
                checked={settings.showHijriDate}
                onCheckedChange={(v) => updateSettings({ showHijriDate: v })}
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{t('settings.timeFormat')}</p>
                <p className="text-[11px] text-muted-foreground">{t('settings.hours24')}</p>
              </div>
              <Switch
                checked={settings.timeFormat24h}
                onCheckedChange={(v) => updateSettings({ timeFormat24h: v })}
              />
            </div>
            <Separator />
            <div>
              <p className="text-sm font-medium">{t('settings.theme')}</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {([
                  { value: 'light' as const, label: t('settings.themeLight'), icon: Sun },
                  { value: 'dark' as const, label: t('settings.themeDark'), icon: Moon },
                  { value: 'system' as const, label: t('settings.themeSystem'), icon: Monitor },
                ]).map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    disabled={!themeReady}
                    onClick={() => setTheme(value)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs transition-colors disabled:opacity-50 ${
                      theme === value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* ── Current Method Info ─────────────────────────────── */}
      <motion.div {...item(5)}>
        <Card className="p-4 bg-muted/30">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary shrink-0 mt-0.5">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold mb-1">{t('settings.calculationMethod')}</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                <span className="font-medium text-foreground">{currentMethod?.name}</span>
                {' — '}
                {t('settings.methodInfo', {
                  fajr: currentMethod?.fajrAngle ?? 0,
                  isha:
                    currentMethod?.ishaAngle != null
                      ? `${currentMethod.ishaAngle}°`
                      : t('settings.ishaAfterMaghrib', { minutes: currentMethod?.ishaMinutes ?? 0 }),
                  asr: settings.asrMethod,
                })}
              </p>
              <p className="text-[11px] text-muted-foreground mt-1">
                {t('settings.coordinates', {
                  lat: settings.latitude,
                  lon: settings.longitude,
                  offset: `${settings.timezone >= 0 ? '+' : ''}${settings.timezone}`,
                })}
                {settings.timezoneName ? ` · ${settings.timezoneName}` : ''}
              </p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* ── Quran Preferences ───────────────────────────────── */}
      <motion.div {...item(5)}>
        <Card className="overflow-hidden">
          <button
            className="w-full text-start"
            onClick={() => setShowQuranSettings(!showQuranSettings)}
          >
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                <BookOpen className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{t('settings.quranSettings')}</p>
                <p className="text-xs text-muted-foreground">{t('settings.quranSettingsDesc')}</p>
              </div>
              <ChevronRight className={`w-4 h-4 text-muted-foreground transition-transform ${showQuranSettings ? 'rotate-90' : ''}`} />
            </CardContent>
          </button>

          {showQuranSettings && (
            <div className="border-t border-border px-4 py-3 bg-muted/20 space-y-4">
              {/* Reading Mode */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.readingMode')}</Label>
                <div className="grid grid-cols-4 gap-2">
                  {[
                    { value: 'mushaf' as const, key: 'quran.readingModeArabic' },
                    { value: 'translation' as const, key: 'quran.readingModeTranslation' },
                    { value: 'both' as const, key: 'quran.readingModeBoth' },
                    { value: 'classic' as const, key: 'quran.readingModeClassic' },
                  ].map((mode) => (
                    <Button
                      key={mode.value}
                      variant={quranSettings.readingMode === mode.value ? 'default' : 'outline'}
                      size="sm"
                      className={`text-xs h-8 ${quranSettings.readingMode === mode.value ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''}`}
                      onClick={() => updateQuranSettings({ readingMode: mode.value })}
                    >
                      {t(mode.key)}
                    </Button>
                  ))}
                </div>
              </div>

              {/* Font Sizes */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Type className="w-3.5 h-3.5 text-muted-foreground" />
                  <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('settings.fontScale')}</Label>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Label className="text-[11px] text-muted-foreground">{t('quran.arabicText')}</Label>
                    <Badge variant="secondary" className="text-[9px] h-4">{quranSettings.arabicFontSize}px</Badge>
                  </div>
                  <Slider
                    value={[quranSettings.arabicFontSize]}
                    min={18}
                    max={48}
                    step={1}
                    onValueChange={([v]) => updateQuranSettings({ arabicFontSize: v })}
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Label className="text-[11px] text-muted-foreground">{t('quran.translationText')}</Label>
                    <Badge variant="secondary" className="text-[9px] h-4">{quranSettings.translationFontSize}px</Badge>
                  </div>
                  <Slider
                    value={[quranSettings.translationFontSize]}
                    min={12}
                    max={24}
                    step={1}
                    onValueChange={([v]) => updateQuranSettings({ translationFontSize: v })}
                  />
                </div>
              </div>

              <Separator />

              {/* Feature Toggles */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-[11px]">{t('quran.translations')}</Label>
                  <Switch checked={quranSettings.showTranslations} onCheckedChange={(v) => updateQuranSettings({ showTranslations: v })} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-[11px]">{t('quran.wordByWord')}</Label>
                    <p className="text-[9px] text-muted-foreground">{t('quran.wordByWordDesc')}</p>
                  </div>
                  <Switch checked={quranSettings.showWordByWord} onCheckedChange={(v) => updateQuranSettings({ showWordByWord: v })} />
                </div>
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="text-[11px]">{t('quran.tajweed')}</Label>
                    <p className="text-[9px] text-muted-foreground">{t('quran.showTajweedColors')}</p>
                  </div>
                  <Switch checked={quranSettings.showTajweed} onCheckedChange={(v) => updateQuranSettings({ showTajweed: v })} />
                </div>
                <div className="flex items-center justify-between">
                  <Label className="text-[11px]">{t('quran.audio')}</Label>
                  <Switch checked={quranSettings.autoScroll} onCheckedChange={(v) => updateQuranSettings({ autoScroll: v })} />
                </div>
              </div>

              <Separator />

              {/* Audio Settings */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Mic className="w-3.5 h-3.5 text-muted-foreground" />
                  <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('settings.audioSettings')}</Label>
                </div>
                <Select value={quranSettings.selectedReciter} onValueChange={(v) => updateQuranSettings({ selectedReciter: v })}>
                  <SelectTrigger className="h-8 text-xs touch-target">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {reciters.map(r => (
                      <SelectItem key={r.id} value={r.id} className="text-xs">{r.name} ({r.style})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Repeat Mode */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Repeat className="w-3.5 h-3.5 text-amber-500" />
                    <Label className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.repeat')}</Label>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([
                      { value: 'off' as const, key: 'quran.repeatOff' },
                      { value: 'each' as const, key: 'quran.repeatEachAyah' },
                      { value: 'range' as const, key: 'quran.repeatRange' },
                    ]).map(({ value, key }) => (
                      <button
                        key={value}
                        onClick={() => updateQuranSettings({ repeatMode: value })}
                        className={`py-1.5 px-2 rounded-lg text-[11px] font-medium transition-all ${
                          quranSettings.repeatMode === value
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-muted/60 text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        {t(key)}
                      </button>
                    ))}
                  </div>
                  {quranSettings.repeatMode !== 'off' && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] text-muted-foreground">×</span>
                      {[1, 2, 3, 5, 10].map(n => (
                        <button
                          key={n}
                          onClick={() => updateQuranSettings({ repeatCount: n })}
                          className={`w-7 h-6 rounded-md text-[11px] font-semibold transition-all ${
                            quranSettings.repeatCount === n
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
                </div>
              </div>

              <Separator />

              {/* Active Translations */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Languages className="w-3.5 h-3.5 text-muted-foreground" />
                  <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{t('quran.translations')}</Label>
                  <Badge variant="secondary" className="text-[9px] h-4 ml-auto">{quranSettings.selectedTranslations.length}/5</Badge>
                </div>
                <div className="space-y-1">
                  {quranSettings.selectedTranslations.map((tid, i) => {
                    const opt = translationOptions.find(o => o.id === tid);
                    return (
                      <div key={tid} className="flex items-center gap-2 text-[11px] px-1">
                        <span>{opt ? getLangFlag(opt.language) : '🌐'}</span>
                        <span className="flex-1 truncate">{opt?.name || tid}</span>
                        {quranSettings.selectedTranslations.length > 1 && (
                          <button
                            className="text-muted-foreground hover:text-red-500 transition-colors"
                            onClick={() => updateQuranSettings({ selectedTranslations: quranSettings.selectedTranslations.filter((_, j) => j !== i) })}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {quranSettings.selectedTranslations.length < 5 && (
                  <Select onValueChange={(v) => {
                    if (!quranSettings.selectedTranslations.includes(v)) {
                      updateQuranSettings({ selectedTranslations: [...quranSettings.selectedTranslations, v] });
                    }
                  }}>
                    <SelectTrigger className="w-full h-7 text-[11px] mt-1 touch-target">
                      <SelectValue placeholder={t('quran.addTranslation')} />
                    </SelectTrigger>
                    <SelectContent>
                      {translationOptions.filter(translOpt => !quranSettings.selectedTranslations.includes(translOpt.id)).map(translOpt => (
                        <SelectItem key={translOpt.id} value={translOpt.id} className="text-xs">
                          <span>{getLangFlag(translOpt.language)} {translOpt.name} ({translOpt.language})</span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
          )}
        </Card>
      </motion.div>

      {/* ── Translations Library ──────────────────────────────── */}
      <motion.div {...item(6)}>
        <Card className="border-border/60">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-500/15 to-blue-500/5 flex items-center justify-center">
                  <Languages className="w-4.5 h-4.5 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{t('settings.downloadTranslations')}</h3>
                  <p className="text-[10px] text-muted-foreground">{t('settings.translationCache')}</p>
                </div>
              </div>
              {translationCacheInfo.entries > 0 && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <HardDrive className="w-3 h-3" /> {translationCacheInfo.sizeMB} MB
                </Badge>
              )}
            </div>
            <Separator />
            <TranslationsDownloadList />
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Audio Recitations ─────────────────────────────────── */}
      <motion.div {...item(7)}>
        <Card className="border-border/60">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500/15 to-emerald-500/5 flex items-center justify-center">
                  <Headphones className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold">{t('settings.audioSettings')}</h3>
                  <p className="text-[10px] text-muted-foreground">{t('settings.downloadQuranAudio')}</p>
                </div>
              </div>
              {audioCacheSize > 0 && (
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <HardDrive className="w-3 h-3" /> {audioCacheSize.toFixed(1)} MB
                </Badge>
              )}
            </div>
            <Separator />
            <AudioDownloadSection />
          </CardContent>
        </Card>
      </motion.div>

      {/* ── Zakat calculator ─────────────────────────────────── */}
      <motion.div {...item(8)}>
        <Card className="overflow-hidden">
          <button
            className="w-full text-start"
            onClick={() => setCurrentView('zakat')}
          >
            <CardContent className="p-4 flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                <Calculator className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold">{t('zakat.title')}</p>
                <p className="text-xs text-muted-foreground">{t('zakat.openDesc')}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </CardContent>
          </button>
        </Card>
      </motion.div>

      {/* ── Reset ───────────────────────────────────────────── */}
      <motion.div {...item(8)}>
        <Button
          variant="outline"
          className="w-full text-destructive hover:text-destructive hover:bg-destructive/10 border-destructive/20"
          onClick={handleReset}
        >
          <RotateCcw className="w-4 h-4 mr-2" />
          {t('settings.resetSettings')}
        </Button>
      </motion.div>
    </div>
  );
}