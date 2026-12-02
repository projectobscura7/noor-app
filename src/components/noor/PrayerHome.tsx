'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Sun, Moon, Sunrise, Sunset, Clock, MapPin, RefreshCw,
  BookOpen, Sparkles, Compass, Hand, Settings, Library,
  ChevronRight, AlertCircle, Star, Loader2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import { useT, useLocale } from '@/lib/i18n';
import { useVerseOfTheDay } from '@/hooks/use-verse-of-the-day';
import { useAppSettings } from '@/lib/app-settings';
import { usePrayerTimes } from '@/hooks/use-prayer-times';
import { formatPrayerTime } from '@/lib/prayer-times';
import { normalizeTimeZone, zonedClock } from '@/lib/timezone';
import { getHijriDayOffset, fromLocalDateKey } from '@/lib/calendar';
import { LOCATION_ERROR_KEYS } from '@/lib/geolocation';
import { LocationPickerDialog } from '@/components/noor/location-picker-dialog';
import { MiniCalendar } from '@/components/noor/mini-calendar';


/** Shown until the persisted settings are loaded, avoiding a wrong-city flash. */
function PrayerHomeSkeleton() {
  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto reader-scroll">
        <div className="px-4 sm:px-6 py-6">
          <div className="max-w-4xl lg:max-w-5xl mx-auto space-y-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-10 w-44 rounded-xl" />
              <Skeleton className="h-10 w-32 rounded-xl" />
            </div>
            <Skeleton className="h-4 w-40 mx-auto rounded" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <Skeleton className="h-28 w-full rounded-2xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

function timeToMinutes(timeStr: string | undefined): number {
  if (!timeStr) return 0;
  const parts = timeStr.split(' ');
  const time = parts[0];
  const period = parts[1] || '';
  const [h, m] = time.split(':').map(Number);
  if (isNaN(h) || isNaN(m)) return 0;
  let hours = h;
  if (period === 'PM' || period === 'م') hours += 12;
  if ((period === 'AM' || period === 'ص') && hours === 12) hours = 0;
  return hours * 60 + (m || 0);
}

const prayerIcons: Record<string, { icon: typeof Sun; gradient: string }> = {
  fajr: { icon: Moon, gradient: 'from-slate-600 to-indigo-800' },
  sunrise: { icon: Sunrise, gradient: 'from-orange-400 to-amber-600' },
  dhuhr: { icon: Sun, gradient: 'from-amber-400 to-yellow-600' },
  asr: { icon: Clock, gradient: 'from-orange-400 to-orange-700' },
  maghrib: { icon: Sunset, gradient: 'from-rose-500 to-pink-700' },
  isha: { icon: Moon, gradient: 'from-violet-600 to-purple-800' },
};

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as any } },
} as any;

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

export default function PrayerHome() {
  const t = useT();
  const locale = useLocale();
  const WEEKDAY_FULL_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
  const setCurrentView = useNoorStore((s) => s.setCurrentView);
  const openSettings = useNoorStore((s) => s.openSettings);
  const { setCurrentSurah, setCurrentView: setQuranView, setCurrentSurahData, setTranslationData, lastReadSurah, lastReadAyah, getDailyGoalProgress, getReadingStreak } = useQuranStore();
  const { settings, hydrated, detecting, locationError, detectLocation } = useAppSettings();
  const { timings, hijri, hijriDate, loading, source, refresh } = usePrayerTimes();

  const [countdown, setCountdown] = useState('');
  const [nextPrayer, setNextPrayer] = useState<string>('');
  const [nextPrayerTomorrow, setNextPrayerTomorrow] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [zoneMinutes, setZoneMinutes] = useState<number | null>(null);
  const [locationOpen, setLocationOpen] = useState(false);
  const miniHijriOffset = useMemo(() => {
    const apiDate = hijriDate ? fromLocalDateKey(hijriDate) : null;
    return getHijriDayOffset(hijri, apiDate ?? undefined);
  }, [hijri, hijriDate]);
  // Streak / daily goal read the persisted zustand store (localStorage). The
  // server renders defaults, so computing them during render caused a
  // hydration mismatch ("Start your streak!" vs "1 day streak"). Fill them in
  // after mount instead.
  const [streak, setStreak] = useState(0);
  const [dailyGoal, setDailyGoal] = useState({ read: 0, goal: 10, percent: 0 });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const locationName = settings.locationName;
  const showDefaultLocationNotice = hydrated && !detecting && !settings.locationDetected;

  useEffect(() => {
    if (!timings) return;

    const update = () => {
      const now = new Date();
      setCurrentTime(now);
      // Prayer clock times belong to the selected city, not the device zone.
      const clock = zonedClock(now, settings.timezoneName);
      const currentMinutes = clock?.minutes ?? now.getHours() * 60 + now.getMinutes();
      const currentSeconds = clock?.seconds ?? now.getSeconds();
      setZoneMinutes(currentMinutes);

      const prayerOrder = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
      let found = false;
      for (const prayer of prayerOrder) {
        const prayerMinutes = timeToMinutes(timings[prayer as keyof typeof timings]);
        if (prayerMinutes > currentMinutes) {
          // Count down the true remaining seconds, not the current second-of-minute.
          const remaining = prayerMinutes * 60 - (currentMinutes * 60 + currentSeconds);
          const hours = Math.floor(remaining / 3600);
          const mins = Math.floor((remaining % 3600) / 60);
          const secs = remaining % 60;
          setCountdown(`${hours}h ${mins}m ${secs}s`);
          setNextPrayer(prayer);
          found = true;
          break;
        }
      }
      if (!found) {
        const fajrMinutes = timeToMinutes(timings.fajr);
        const remaining =
          (24 * 60 - currentMinutes) * 60 - currentSeconds + fajrMinutes * 60;
        const hours = Math.floor(remaining / 3600);
        const mins = Math.floor((remaining % 3600) / 60);
        setCountdown(`${hours}h ${mins}m`);
        setNextPrayer('fajr');
        setNextPrayerTomorrow(true);
      } else {
        setNextPrayerTomorrow(false);
      }
    };

    update();
    timerRef.current = setInterval(update, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timings, settings.timezoneName]);

  const handleOpenQuran = (surah?: number) => {
    if (surah) {
      setCurrentSurah(surah);
      setCurrentSurahData(null);
      setTranslationData(null);
    }
    setQuranView('reader');
    setCurrentView('quran');
  };

  // Localized verse of the day — synced to app language
  const { verse: dailyVerse } = useVerseOfTheDay(locale);
  const lastReadSurahInfo = lastReadSurah ? getSurahByNumber(lastReadSurah) : null;
  const displayTimeZone = useMemo(
    () => normalizeTimeZone(settings.timezoneName),
    [settings.timezoneName]
  );
  const timeStr = currentTime.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !settings.timeFormat24h,
    ...(displayTimeZone ? { timeZone: displayTimeZone } : {}),
  });

  // Hydration-safe: read persisted progress only after mount.
  useEffect(() => {
    setStreak(getReadingStreak());
    setDailyGoal(getDailyGoalProgress());
  }, [getReadingStreak, getDailyGoalProgress]);

  if (!hydrated) return <PrayerHomeSkeleton />;

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto reader-scroll">
        <div className="px-4 sm:px-6 pb-8">
          <div className="max-w-4xl lg:max-w-5xl mx-auto">

            {/* ── Header ── */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="pt-6 pb-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center text-white shadow-md shadow-amber-200/30 dark:shadow-amber-900/30">
                      <Star className="h-5 w-5" />
                    </div>
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">نور</h1>
                      <p className="text-xs text-muted-foreground font-medium">Noor · {t('nav.islamicCompanion')}</p>
                    </div>
                  </div>
                </div>
                <div className="text-end">
                  <p className="text-xl font-semibold text-foreground tabular-nums" suppressHydrationWarning><bdi dir="ltr">{timeStr}</bdi></p>
                  <p className="text-xs text-muted-foreground" suppressHydrationWarning>
                    <bdi dir="ltr">
                      {(() => {
                        const now = new Date();
                        const dayIdx = now.getDay();
                        const weekdayName = t(`home.weekDaysFull.${WEEKDAY_FULL_KEYS[dayIdx]}`);
                        const dateStr = now.toLocaleDateString(locale, { month: 'long', day: 'numeric', year: 'numeric' });
                        return `${weekdayName}, ${dateStr}`;
                      })()}
                    </bdi>
                  </p>
                </div>
              </div>
            </motion.div>

            {/* ── Location bar ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-3">
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
                {detecting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{t('home.detectingLocation')}</span>
                  </>
                ) : (
                  <>
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{locationName || `${settings.latitude.toFixed(2)}°, ${settings.longitude.toFixed(2)}°`}</span>
                    {!settings.locationDetected && (
                      <span className="text-amber-800 dark:text-amber-300">· {t('location.defaultTitle')}</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 px-2 text-[10px]"
                      onClick={() => setLocationOpen(true)}
                    >
                      {t('settings.changeLocation')}
                    </Button>
                  </>
                )}
              </div>
            </motion.div>

            {/* ── Location fallback notice (non-blocking) ── */}
            {showDefaultLocationNotice && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <Card className="border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30">
                  <div className="p-4">
                    <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                      {t('location.defaultTitle')}
                    </p>
                    <p className="mt-1 text-xs text-amber-800 dark:text-amber-200">
                      <bdi dir="ltr">{t('location.defaultBody', { city: locationName })}</bdi>
                    </p>
                    {locationError && (
                      <p className="mt-1.5 text-xs text-destructive">
                        <bdi dir="ltr">{t(LOCATION_ERROR_KEYS[locationError])}</bdi>
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => void detectLocation()}>
                        <RefreshCw className="h-3.5 w-3.5 me-1.5" /> {t('common.retry')}
                      </Button>
                      <Button size="sm" onClick={() => setLocationOpen(true)}>
                        <MapPin className="h-3.5 w-3.5 me-1.5" /> {t('settings.changeLocation')}
                      </Button>
                    </div>
                  </div>
                </Card>
              </motion.div>
            )}

            {settings.locationDetected && locationError && !detecting && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-amber-800 dark:text-amber-300">
                  <AlertCircle className="h-3.5 w-3.5" />
                  <span>{t('location.updateFailed', { city: locationName })}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-[10px]"
                    onClick={() => void detectLocation()}
                  >
                    {t('common.retry')}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ── Hijri Date ── */}
            {hijri && settings.showHijriDate && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <Card className="border-0 shadow-sm">
                  <div className="p-4 text-center">
                    <p className="text-lg sm:text-xl font-arabic text-foreground/90 leading-relaxed" dir="rtl">
                      {hijri.fullAr || ''}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1"><bdi dir="ltr">{hijri.full || hijri.formatted}</bdi></p>
                  </div>
                </Card>
              </motion.div>
            )}

            {/* ── Next Prayer Countdown ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              {loading && !timings ? (
                <Card className="border-0 shadow-lg overflow-hidden">
                  <div className="p-6 sm:p-8 text-center">
                    <Skeleton className="h-16 w-48 mx-auto mb-3 rounded-lg" />
                    <Skeleton className="h-4 w-32 mx-auto rounded" />
                  </div>
                </Card>
              ) : timings ? (
                <Card className="border-0 shadow-lg overflow-hidden relative">
                  <div className="absolute inset-0 bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 dark:from-amber-700 dark:via-orange-800 dark:to-rose-900" />
                  <div className="absolute inset-0 opacity-[0.05]" style={{
                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`,
                  }} />
                  <div className="absolute top-3 right-3 sm:top-4 sm:right-4 opacity-10">
                    <svg width="80" height="80" viewBox="0 0 100 100" fill="none">
                      <path d="M50 5 C20 5, 5 30, 5 55 L5 95 L95 95 L95 55 C95 30, 80 5, 50 5Z" stroke="white" strokeWidth="2" fill="none" />
                      <circle cx="50" cy="35" r="15" stroke="white" strokeWidth="1.5" fill="none" />
                    </svg>
                  </div>
                  <div className="relative z-10 p-6 sm:p-8">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                        <Clock className="h-4 w-4 text-white" />
                      </div>
                      <p className="text-xs font-semibold text-amber-100 uppercase tracking-wider">{t('home.nextPrayer')}</p>
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-3xl sm:text-4xl font-bold text-white leading-tight">
                          {t(`prayer.names.${nextPrayer}`)}
                          {nextPrayerTomorrow ? ` (${t('home.tomorrow')})` : ''}
                        </p>
                        <p className="text-2xl sm:text-3xl font-light text-white/80 mt-1 tabular-nums">
                          <bdi dir="ltr">
                            {formatPrayerTime(
                              timings[nextPrayer as keyof typeof timings] || '',
                              settings.timeFormat24h
                            )}
                          </bdi>
                        </p>
                      </div>
                      <div className="text-end">
                        <p className="text-2xl sm:text-3xl font-bold text-white tabular-nums"><bdi dir="ltr">{countdown}</bdi></p>
                        <p className="text-xs text-amber-200/70 mt-1">{t('home.remaining')}</p>
                      </div>
                    </div>
                  </div>
                </Card>
              ) : (
                <Card className="border-0 shadow-lg overflow-hidden">
                  <div className="p-6 sm:p-8 text-center">
                    <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
                      <AlertCircle className="h-7 w-7 text-muted-foreground" />
                    </div>
                    <p className="text-sm text-foreground font-medium mb-1">
                      {t('location.timesUnavailable')}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                      <Button size="sm" variant="outline" onClick={refresh}>
                        <RefreshCw className="h-3.5 w-3.5 me-1.5" /> {t('common.retry')}
                      </Button>
                      <Button size="sm" onClick={() => setLocationOpen(true)}>
                        <MapPin className="h-3.5 w-3.5 me-1.5" /> {t('settings.changeLocation')}
                      </Button>
                    </div>
                  </div>
                </Card>
              )}
            </motion.div>

            {/* ── Prayer Times Grid ── */}
            {timings && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <Card className="border-0 shadow-sm">
                  <div className="p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">{t('home.prayerTimes')}</h2>
                        {!loading && source !== 'api' && (
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                            {source === 'cache' ? t('common.cached') : t('common.offline')}
                          </span>
                        )}
                      </div>
                      <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground hover:text-foreground" onClick={refresh}>
                        <RefreshCw className="h-3 w-3 me-1" /> {t('common.refresh')}
                      </Button>
                    </div>
                    <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {Object.entries(timings).map(([name, time]) => {
                        const iconData = prayerIcons[name];
                        if (!iconData) return null;
                        const Icon = iconData.icon;
                        const isNext = name === nextPrayer;
                        const prayerMins = timeToMinutes(time);
                        const nowMins =
                          zoneMinutes ?? currentTime.getHours() * 60 + currentTime.getMinutes();
                        const isPassed = !isNext && (name === 'fajr' && nowMins > 12 * 60 ? false : prayerMins < nowMins);

                        return (
                          <motion.div
                            key={name}
                            variants={fadeUp}
                            className={`relative rounded-xl p-3.5 transition-all duration-200 ${
                              isNext
                                ? 'bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-400/50 dark:border-amber-600/50 shadow-sm'
                                : isPassed
                                  ? 'bg-muted/30 border border-border/30 opacity-60'
                                  : 'bg-muted/50 border border-border/30 hover:bg-muted/70'
                            }`}
                          >
                            {isNext && (
                              <div className="absolute -top-1.5 start-3">
                                <span className="bg-amber-500 text-[#030208] text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">{t('common.next')}</span>
                              </div>
                            )}
                            <div className="flex items-center gap-2.5 mb-1.5">
                              <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${iconData.gradient} flex items-center justify-center shadow-sm`}>
                                <Icon className="h-4 w-4 text-white" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-foreground">{t(`prayer.names.${name}`)}</p>
                              </div>
                            </div>
                            <p className={`text-lg font-bold tabular-nums ${isNext ? 'text-amber-700 dark:text-amber-400' : 'text-foreground'}`}>
                              <bdi dir="ltr">{formatPrayerTime(time, settings.timeFormat24h)}</bdi>
                            </p>
                          </motion.div>
                        );
                      })}
                    </motion.div>
                  </div>
                </Card>
              </motion.div>
            )}

            {/* ── Islamic Calendar preview ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              <MiniCalendar
                onOpen={() => setCurrentView('calendar')}
                hijriDayOffset={miniHijriOffset}
              />
            </motion.div>

            {/* ── Verse of the Day ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              <Card className="cursor-pointer border-0 shadow-sm hover:shadow-md transition-all duration-200" onClick={() => handleOpenQuran(dailyVerse.surah)}>
                <div className="p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                      <Sparkles className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">{t('quran.verseOfTheDay')}</p>
                  </div>
                  <p className="text-xl sm:text-2xl font-arabic text-foreground/90 leading-relaxed mb-2" dir="rtl">
                    {dailyVerse.arabic}
                  </p>
                  <p className="text-sm text-muted-foreground italic leading-relaxed">
                    &ldquo;{dailyVerse.text}&rdquo;
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <p className="text-xs text-muted-foreground font-medium">{dailyVerse.name}</p>
                    <div className="flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>{t('common.read')}</span>
                      <ChevronRight className="h-3 w-3" />
                    </div>
                  </div>
                </div>
              </Card>
            </motion.div>

            {/* ── Two-Column Cards ── */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              {/* Continue Reading */}
              <motion.div variants={fadeUp} initial="hidden" animate="show">
                <Card className="cursor-pointer hover:shadow-md transition-all border-0 shadow-sm h-full" onClick={() => handleOpenQuran(lastReadSurah || 1)}>
                  <div className="p-5 flex flex-col h-full">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 flex items-center justify-center">
                        <BookOpen className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">{t('home.continueReading')}</p>
                        <p className="text-[11px] text-muted-foreground">{t('home.holyQuran')}</p>
                      </div>
                    </div>
                    {lastReadSurahInfo ? (
                      <>
                        <div className="flex-1">
                          <p className="text-2xl font-arabic text-foreground/90" dir="rtl">{lastReadSurahInfo.name}</p>
                          <p className="text-sm font-semibold text-foreground mt-1">{lastReadSurahInfo.englishName}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">{t('quran.ayah')} {lastReadAyah || 1}</p>
                        </div>
                        <div className="mt-3 flex items-center justify-center gap-1.5 bg-emerald-600 text-white text-xs font-semibold px-4 py-2.5 rounded-xl hover:bg-emerald-700 transition-colors w-full">
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{t('home.resume')}</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </div>
                      </>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-center min-h-[100px]">
                        <p className="text-sm text-muted-foreground">{t('home.startReading')}</p>
                      </div>
                    )}
                  </div>
                </Card>
              </motion.div>

              {/* Daily Goal */}
              <motion.div variants={fadeUp} initial="hidden" animate="show">
                <Card className="border-0 shadow-sm h-full">
                  <div className="p-5 flex flex-col h-full">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-9 h-9 rounded-xl bg-orange-50 dark:bg-orange-900/30 flex items-center justify-center">
                        <Sun className="h-4.5 w-4.5 text-orange-500 dark:text-orange-400" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-foreground">{t('home.readingGoal')}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {streak > 0
                            ? t('home.dayStreak', { count: streak })
                            : t('home.startStreak')}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-5 flex-1">
                      <div className="relative w-20 h-20 flex-shrink-0">
                        <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-muted/40" />
                          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${dailyGoal.percent}, 100`} className="text-emerald-500" style={{ transition: 'stroke-dasharray 0.5s ease' }} />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-lg font-bold text-foreground leading-none">{dailyGoal.percent}%</span>
                          <span className="text-[9px] text-muted-foreground">{t('home.complete')}</span>
                        </div>
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex items-baseline gap-1">
                          <span className="text-2xl font-bold text-foreground">{dailyGoal.read}</span>
                          <span className="text-sm text-muted-foreground">/ {dailyGoal.goal}</span>
                        </div>
                        <div className="h-2 bg-muted rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-500 rounded-full transition-all duration-500" style={{ width: `${Math.min(dailyGoal.percent, 100)}%` }} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {dailyGoal.percent >= 100
                            ? t('home.goalComplete')
                            : t('home.versesToGo', { count: dailyGoal.goal - dailyGoal.read })}
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            </div>

            {/* ── Quick Access Grid ── */}
            <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-5">
              <h2 className="text-sm font-semibold text-foreground mb-3 px-0.5">{t('home.quickActions')}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {([
                  { id: 'quran' as NoorViewType, labelKey: 'nav.quran', icon: BookOpen, gradient: 'from-emerald-500 to-emerald-700' },
                  { id: 'tasbeeh' as NoorViewType, labelKey: 'nav.dhikr', icon: Hand, gradient: 'from-amber-500 to-orange-600' },
                  { id: 'qibla' as NoorViewType, labelKey: 'nav.qibla', icon: Compass, gradient: 'from-teal-500 to-cyan-700' },
                  { id: 'ebooks' as NoorViewType, labelKey: 'nav.books', icon: Library, gradient: 'from-sky-500 to-blue-700' },
                  { id: 'more' as NoorViewType, labelKey: 'nav.settings', icon: Settings, gradient: 'from-stone-500 to-stone-700' },
                ]).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        if (item.id === 'more') {
                          openSettings(null);
                        } else {
                          setCurrentView(item.id);
                        }
                      }}
                      className="group flex flex-col items-center gap-2.5 p-4 rounded-xl bg-card border border-border/50 hover:shadow-md hover:border-amber-200 dark:hover:border-amber-800/60 transition-all duration-200"
                    >
                      <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${item.gradient} flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform`}>
                        <Icon className="h-5 w-5 text-white" />
                      </div>
                      <span className="text-sm font-medium text-foreground">{t(item.labelKey)}</span>
                    </button>
                  );
                })}
              </div>
            </motion.div>

            <LocationPickerDialog open={locationOpen} onOpenChange={setLocationOpen} />
          </div>
        </div>
      </div>
    </div>
  );
}