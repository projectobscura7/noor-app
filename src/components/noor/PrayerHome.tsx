'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Sun, Moon, Sunrise, Sunset, Clock, MapPin, RefreshCw,
  BookOpen, Sparkles, Compass, Hand, Settings, Library,
  ChevronRight, AlertCircle, Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNoorStore, type NoorViewType } from '@/stores/useNoorStore';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import { useT, useLocale } from '@/lib/i18n';
import { useVerseOfTheDay } from '@/hooks/use-verse-of-the-day';
import { useAppSettings } from '@/lib/app-settings';
import { usePrayerTimes } from '@/hooks/use-prayer-times';
import { formatPrayerTime, prayerTimeToMinutes } from '@/lib/prayer-times';
import { normalizeTimeZone, zonedClock } from '@/lib/timezone';
import { getHijriDayOffset, fromLocalDateKey } from '@/lib/calendar';
import { LOCATION_ERROR_KEYS } from '@/lib/geolocation';
import { LocationPickerDialog } from '@/components/noor/location-picker-dialog';
import { MiniCalendar } from '@/components/noor/mini-calendar';
import { cn } from '@/lib/utils';

const PRAYER_ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const WEEKDAY_FULL_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;

/**
 * Each prayer gets its own colour family so the day reads as a journey rather
 * than a wall of green: indigo dawn, amber noon, terracotta afternoon, rose
 * sunset, violet night. The hero gradient follows the next prayer.
 */
const PRAYER_STYLES: Record<string, {
  icon: typeof Sun;
  hero: string;
  tile: string;
  iconBg: string;
  accent: string;
  glow: string;
}> = {
  fajr: {
    icon: Moon,
    hero: 'from-[#101c3a] via-[#142850] to-[#0d3b3a]',
    tile: 'border-indigo-200/70 bg-indigo-50/70 dark:border-indigo-800/40 dark:bg-indigo-950/30',
    iconBg: 'from-indigo-400 to-blue-700',
    accent: 'text-indigo-700 dark:text-indigo-300',
    glow: 'bg-indigo-300/20',
  },
  sunrise: {
    icon: Sunrise,
    hero: 'from-[#3a1d0e] via-[#5a2a12] to-[#7a3a16]',
    tile: 'border-orange-200/70 bg-orange-50/70 dark:border-orange-800/40 dark:bg-orange-950/30',
    iconBg: 'from-amber-400 to-orange-600',
    accent: 'text-orange-700 dark:text-orange-300',
    glow: 'bg-amber-300/20',
  },
  dhuhr: {
    icon: Sun,
    hero: 'from-[#3f2a04] via-[#5f3e06] to-[#7a4e08]',
    tile: 'border-amber-200/70 bg-amber-50/70 dark:border-amber-800/40 dark:bg-amber-950/30',
    iconBg: 'from-amber-400 to-yellow-600',
    accent: 'text-amber-700 dark:text-amber-300',
    glow: 'bg-amber-200/25',
  },
  asr: {
    icon: Clock,
    hero: 'from-[#3a1b10] via-[#552614] to-[#6a3118]',
    tile: 'border-rose-200/70 bg-rose-50/60 dark:border-rose-900/40 dark:bg-rose-950/25',
    iconBg: 'from-orange-500 to-rose-700',
    accent: 'text-rose-700 dark:text-rose-300',
    glow: 'bg-orange-300/20',
  },
  maghrib: {
    icon: Sunset,
    hero: 'from-[#3a0f2a] via-[#5a1738] to-[#2a1030]',
    tile: 'border-rose-200/70 bg-rose-50/70 dark:border-rose-900/40 dark:bg-rose-950/30',
    iconBg: 'from-rose-500 to-pink-700',
    accent: 'text-rose-700 dark:text-rose-300',
    glow: 'bg-rose-300/20',
  },
  isha: {
    icon: Moon,
    hero: 'from-[#1b1236] via-[#241548] to-[#0d2340]',
    tile: 'border-violet-200/70 bg-violet-50/70 dark:border-violet-800/40 dark:bg-violet-950/30',
    iconBg: 'from-violet-500 to-purple-800',
    accent: 'text-violet-700 dark:text-violet-300',
    glow: 'bg-violet-300/20',
  },
};

/** Shown until the persisted settings are loaded, avoiding a wrong-city flash. */
function PrayerHomeSkeleton() {
  return (
    <div className="flex h-full flex-col">
      <div className="reader-scroll flex-1 overflow-y-auto">
        <div className="px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-4xl space-y-4 lg:max-w-5xl">
            <div className="flex items-center justify-between">
              <Skeleton className="h-12 w-52 rounded-2xl" />
              <Skeleton className="h-12 w-36 rounded-2xl" />
            </div>
            <Skeleton className="h-52 w-full rounded-[1.75rem]" />
            <Skeleton className="h-28 w-full rounded-2xl" />
            <Skeleton className="h-44 w-full rounded-2xl" />
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' as any } },
} as any;

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

function CrescentMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
    </svg>
  );
}

export default function PrayerHome() {
  const t = useT();
  const locale = useLocale();
  const setCurrentView = useNoorStore((s) => s.setCurrentView);
  const openSettings = useNoorStore((s) => s.openSettings);
  const { setCurrentSurah, setCurrentView: setQuranView, setCurrentSurahData, setTranslationData, lastReadSurah, lastReadAyah, getDailyGoalProgress, getReadingStreak } = useQuranStore();
  const { settings, hydrated, detecting, locationError, detectLocation } = useAppSettings();
  const { timings, hijri, hijriDate, loading, source, refresh } = usePrayerTimes();

  const [countdown, setCountdown] = useState('');
  const [nextPrayer, setNextPrayer] = useState<string>('');
  const [nextPrayerTomorrow, setNextPrayerTomorrow] = useState(false);
  const [nextProgress, setNextProgress] = useState(0);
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

      let next = '';
      let tomorrow = false;
      for (const prayer of PRAYER_ORDER) {
        const prayerMinutes = prayerTimeToMinutes(timings[prayer as keyof typeof timings]);
        if (prayerMinutes > currentMinutes) {
          // Count down the true remaining seconds, not the current second-of-minute.
          const remaining = prayerMinutes * 60 - (currentMinutes * 60 + currentSeconds);
          const hours = Math.floor(remaining / 3600);
          const mins = Math.floor((remaining % 3600) / 60);
          const secs = remaining % 60;
          setCountdown(`${hours}h ${mins}m ${secs}s`);
          next = prayer;
          break;
        }
      }
      if (!next) {
        const fajrMinutes = prayerTimeToMinutes(timings.fajr);
        const remaining =
          (24 * 60 - currentMinutes) * 60 - currentSeconds + fajrMinutes * 60;
        const hours = Math.floor(remaining / 3600);
        const mins = Math.floor((remaining % 3600) / 60);
        setCountdown(`${hours}h ${mins}m`);
        next = 'fajr';
        tomorrow = true;
      }
      setNextPrayer(next);
      setNextPrayerTomorrow(tomorrow);

      // Fraction of the interval between the previous prayer and the next one,
      // used by the hero's progress rail.
      const nextIdx = PRAYER_ORDER.indexOf(next as (typeof PRAYER_ORDER)[number]);
      const prev = PRAYER_ORDER[(nextIdx - 1 + PRAYER_ORDER.length) % PRAYER_ORDER.length];
      let prevMinutes = prayerTimeToMinutes(timings[prev as keyof typeof timings]);
      let nextMinutes = prayerTimeToMinutes(timings[next as keyof typeof timings]);
      if (tomorrow) nextMinutes += 24 * 60;
      if (prevMinutes > nextMinutes) prevMinutes -= 24 * 60;
      const total = (nextMinutes - prevMinutes) * 60;
      const elapsed = currentMinutes * 60 + currentSeconds - prevMinutes * 60;
      setNextProgress(total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 0);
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

  const dayIdx = currentTime.getDay();
  const weekdayName = t(`home.weekDaysFull.${WEEKDAY_FULL_KEYS[dayIdx]}`);
  const dateStr = currentTime.toLocaleDateString(locale, { month: 'long', day: 'numeric', year: 'numeric' });
  const greeting = dayIdx === 5 ? t('home.fridayGreeting') : t('home.greeting');
  const style = PRAYER_STYLES[nextPrayer] ?? PRAYER_STYLES.dhuhr;
  const NextIcon = style.icon;
  const nextIndex = PRAYER_ORDER.indexOf(nextPrayer as (typeof PRAYER_ORDER)[number]);
  const previousPrayer = nextIndex >= 0 ? PRAYER_ORDER[(nextIndex - 1 + PRAYER_ORDER.length) % PRAYER_ORDER.length] : PRAYER_ORDER[5];
  const locationLabel = locationName || `${settings.latitude.toFixed(2)}°, ${settings.longitude.toFixed(2)}°`;

  const quickActions: { id: NoorViewType; label: string; sub?: string; icon: typeof Sun; tone: string; chip: string; text: string }[] = [
    { id: 'tasbeeh', label: t('nav.dhikr'), sub: t('home.dhikrCounter'), icon: Hand, tone: 'border-amber-200/70 bg-amber-50/80 dark:border-amber-800/40 dark:bg-amber-950/30', chip: 'from-amber-400 to-orange-600', text: 'text-amber-900 dark:text-amber-200' },
    { id: 'qibla', label: t('nav.qibla'), icon: Compass, tone: 'border-teal-200/70 bg-teal-50/80 dark:border-teal-800/40 dark:bg-teal-950/30', chip: 'from-teal-400 to-cyan-700', text: 'text-teal-900 dark:text-teal-200' },
    { id: 'ebooks', label: t('nav.books'), sub: t('home.bookLibrary'), icon: Library, tone: 'border-indigo-200/70 bg-indigo-50/80 dark:border-indigo-800/40 dark:bg-indigo-950/30', chip: 'from-indigo-400 to-blue-700', text: 'text-indigo-900 dark:text-indigo-200' },
    { id: 'more', label: t('nav.settings'), icon: Settings, tone: 'border-stone-200/80 bg-stone-100/80 dark:border-stone-800/50 dark:bg-stone-900/40', chip: 'from-stone-500 to-stone-700', text: 'text-stone-800 dark:text-stone-200' },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="reader-scroll flex-1 overflow-y-auto">
        <div className="px-4 pb-10 sm:px-6">
          <div className="mx-auto max-w-4xl lg:max-w-5xl">

            {/* ── Header ── */}
            <motion.header
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="pt-6 pb-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.26em] text-muted-foreground">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-stone-950 shadow-sm">
                      <CrescentMark className="h-4 w-4" />
                    </span>
                    <span className="truncate">
                      Noor<span className="hidden sm:inline"> · {t('nav.islamicCompanion')}</span>
                    </span>
                  </div>
                  <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl" suppressHydrationWarning>
                    {greeting}
                  </h1>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setLocationOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm transition-colors hover:bg-muted/60 hover:text-foreground"
                    >
                      {detecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
                      <span className="max-w-[11rem] truncate">{detecting ? t('home.detectingLocation') : locationLabel}</span>
                      <ChevronRight className="h-3 w-3 opacity-60" />
                    </button>
                    {!settings.locationDetected && !detecting && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {t('location.defaultTitle')}
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <p className="text-xl font-semibold tabular-nums text-foreground sm:text-2xl" suppressHydrationWarning>
                    <bdi dir="ltr">{timeStr}</bdi>
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground" suppressHydrationWarning>
                    <bdi dir="ltr">{weekdayName}, {dateStr}</bdi>
                  </p>
                  {hijri && settings.showHijriDate && (
                    <p className="mt-1 text-[11px] font-medium text-amber-700 dark:text-amber-300" suppressHydrationWarning>
                      <bdi dir="ltr">{hijri.full || hijri.formatted}</bdi>
                    </p>
                  )}
                </div>
              </div>
            </motion.header>

            {/* ── Location notices ── */}
            {showDefaultLocationNotice && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 dark:border-amber-800/40 dark:bg-amber-950/30">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-amber-900 dark:text-amber-200">{t('location.defaultTitle')}</p>
                    <p className="mt-0.5 text-[11px] text-amber-800/80 dark:text-amber-200/70">
                      <bdi dir="ltr">{t('location.defaultBody', { city: locationName })}</bdi>
                    </p>
                    {locationError && (
                      <p className="mt-1 text-[11px] text-destructive">
                        <bdi dir="ltr">{t(LOCATION_ERROR_KEYS[locationError])}</bdi>
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button size="sm" variant="outline" className="h-7 px-2.5 text-[11px]" onClick={() => void detectLocation()}>
                      <RefreshCw className="h-3 w-3 me-1" /> {t('common.retry')}
                    </Button>
                    <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => setLocationOpen(true)}>
                      <MapPin className="h-3 w-3 me-1" /> {t('settings.changeLocation')}
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}

            {settings.locationDetected && locationError && !detecting && (
              <motion.div variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-amber-200/70 bg-amber-50/60 px-4 py-2.5 text-[11px] text-amber-900 dark:border-amber-800/40 dark:bg-amber-950/20 dark:text-amber-200">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span className="min-w-0 flex-1">{t('location.updateFailed', { city: locationName })}</span>
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px]" onClick={() => void detectLocation()}>
                    {t('common.retry')}
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ── Next prayer hero ── */}
            <motion.section variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              {loading && !timings ? (
                <div className="rounded-[1.75rem] border border-border/50 bg-card p-6 shadow-sm sm:p-8">
                  <Skeleton className="mx-auto mb-3 h-16 w-48 rounded-xl" />
                  <Skeleton className="mx-auto h-4 w-32 rounded" />
                </div>
              ) : timings && nextPrayer ? (
                <div className={cn('relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br p-5 text-white shadow-xl shadow-stone-900/10 sm:p-7', style.hero)}>
                  <div className="islamic-pattern-star pointer-events-none absolute inset-0 opacity-25" />
                  <div className={cn('pointer-events-none absolute -end-12 -top-16 h-52 w-52 rounded-full blur-3xl', style.glow)} />
                  <div className="pointer-events-none absolute -bottom-20 -start-10 h-52 w-52 rounded-full bg-white/5 blur-3xl" />

                  <div className="relative flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80 backdrop-blur-sm">
                      <Clock className="h-3 w-3" />
                      {t('home.nextPrayer')}
                    </span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white/70 backdrop-blur-sm">
                      <NextIcon className="h-4 w-4" />
                    </span>
                  </div>

                  <div className="relative mt-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <h2 className="text-3xl font-semibold tracking-tight sm:text-4xl">
                          {t(`prayer.names.${nextPrayer}`)}
                        </h2>
                        <span className="text-lg font-light text-white/70 tabular-nums">
                          <bdi dir="ltr">
                            {formatPrayerTime(timings[nextPrayer as keyof typeof timings] || '', settings.timeFormat24h)}
                          </bdi>
                        </span>
                      </div>
                      {nextPrayerTomorrow && (
                        <span className="mt-2 inline-flex rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white/70">
                          {t('home.tomorrow')}
                        </span>
                      )}
                    </div>
                    <div className="text-start sm:text-end">
                      <p className="text-3xl font-semibold tabular-nums sm:text-4xl">
                        <bdi dir="ltr">{countdown}</bdi>
                      </p>
                      <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-white/75">{t('home.remaining')}</p>
                    </div>
                  </div>

                  <div className="relative mt-6">
                    <div className="flex items-center justify-between text-[10px] uppercase tracking-[0.14em] text-white/70">
                      <span>{t(`prayer.names.${previousPrayer}`)}</span>
                      <span>{t(`prayer.names.${nextPrayer}`)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-amber-300 via-amber-200 to-white transition-[width] duration-700 ease-out"
                        style={{ width: `${Math.round(nextProgress * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-[1.75rem] border border-border/60 bg-card p-6 text-center shadow-sm sm:p-8">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
                    <AlertCircle className="h-7 w-7 text-muted-foreground" />
                  </div>
                  <p className="text-sm font-medium text-foreground">{t('location.timesUnavailable')}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                    <Button size="sm" variant="outline" onClick={refresh}>
                      <RefreshCw className="h-3.5 w-3.5 me-1.5" /> {t('common.retry')}
                    </Button>
                    <Button size="sm" onClick={() => setLocationOpen(true)}>
                      <MapPin className="h-3.5 w-3.5 me-1.5" /> {t('settings.changeLocation')}
                    </Button>
                  </div>
                </div>
              )}
            </motion.section>

            {/* ── Prayer journey ── */}
            {timings && (
              <motion.section variants={fadeUp} initial="hidden" animate="show" className="mb-4">
                <div className="rounded-2xl border border-border/50 bg-card p-4 shadow-sm">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-foreground">{t('home.todaysPrayerTimes')}</h2>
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
                  <motion.ol variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                    {PRAYER_ORDER.map((name) => {
                      const time = timings[name as keyof typeof timings];
                      const itemStyle = PRAYER_STYLES[name];
                      const Icon = itemStyle.icon;
                      const isNext = name === nextPrayer;
                      const prayerMins = prayerTimeToMinutes(time);
                      const nowMins = zoneMinutes ?? currentTime.getHours() * 60 + currentTime.getMinutes();
                      const isPassed = !isNext && prayerMins < nowMins;
                      return (
                        <motion.li
                          key={name}
                          variants={fadeUp}
                          className={cn(
                            'relative rounded-2xl border p-3 transition-all duration-200',
                            itemStyle.tile,
                            isNext && 'ring-2 ring-amber-400/80 shadow-sm',
                            isPassed && 'opacity-60'
                          )}
                        >
                          <div className="mb-2 flex items-center gap-2">
                            <span className={cn('flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br text-white shadow-sm', itemStyle.iconBg)}>
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className={cn('truncate text-[11px] font-semibold', itemStyle.accent)}>{t(`prayer.names.${name}`)}</span>
                            {isNext && (
                              <span className="ms-auto rounded-full bg-amber-500 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-stone-950">
                                {t('common.next')}
                              </span>
                            )}
                          </div>
                          <p className="text-lg font-bold tabular-nums text-foreground">
                            <bdi dir="ltr">{formatPrayerTime(time, settings.timeFormat24h)}</bdi>
                          </p>
                        </motion.li>
                      );
                    })}
                  </motion.ol>
                </div>
              </motion.section>
            )}

            {/* ── Verse of the day ── */}
            <motion.section variants={fadeUp} initial="hidden" animate="show" className="mb-4">
              <button
                type="button"
                onClick={() => handleOpenQuran(dailyVerse.surah)}
                className="group relative w-full overflow-hidden rounded-2xl border border-amber-200/80 bg-gradient-to-br from-[#fdf8ec] via-[#faf1dc] to-[#f3e5c4] p-5 text-start shadow-sm transition-all duration-200 hover:shadow-md dark:border-amber-900/40 dark:from-[#1c1810] dark:via-[#17130c] dark:to-[#12100a]"
              >
                <div className="islamic-pattern-arabesque pointer-events-none absolute inset-0 opacity-[0.12] dark:opacity-[0.08]" />
                <div className="pointer-events-none absolute -end-10 -top-12 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl dark:bg-amber-500/10" />
                <div className="relative">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-300 to-orange-500 text-stone-950 shadow-sm">
                        <Sparkles className="h-4 w-4" />
                      </span>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-800 dark:text-amber-300">
                        {t('quran.verseOfTheDay')}
                      </p>
                    </div>
                  </div>
                  <p className="mb-2 font-arabic text-xl leading-loose text-[#4a3410] dark:text-amber-100/90 sm:text-2xl" dir="rtl">
                    {dailyVerse.arabic}
                  </p>
                  <p className="text-sm italic leading-relaxed text-[#6b5a3a] dark:text-amber-100/75">
                    &ldquo;{dailyVerse.text}&rdquo;
                  </p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-amber-800/70 dark:text-amber-300/60">{dailyVerse.name}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 transition-colors group-hover:text-amber-900 dark:text-amber-300 dark:group-hover:text-amber-200">
                      <BookOpen className="h-3.5 w-3.5" />
                      {t('common.read')}
                      <ChevronRight className="h-3 w-3" />
                    </span>
                  </div>
                </div>
              </button>
            </motion.section>

            {/* ── Reading row ── */}
            <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <motion.section variants={fadeUp} initial="hidden" animate="show" className="h-full">
                <button
                  type="button"
                  onClick={() => handleOpenQuran(lastReadSurah || 1)}
                  className="group relative flex h-full w-full flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-[#063b34] via-[#075047] to-[#0a3a4a] p-5 text-start text-white shadow-sm transition-all duration-200 hover:shadow-lg"
                >
                  <div className="islamic-pattern pointer-events-none absolute inset-0 opacity-10" />
                  <div className="pointer-events-none absolute -end-10 -top-12 h-36 w-36 rounded-full bg-emerald-300/15 blur-2xl" />
                  <div className="relative mb-3 flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/10 text-emerald-200">
                      <BookOpen className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">{t('home.continueReading')}</p>
                      <p className="text-[11px] text-white/55">{t('home.holyQuran')}</p>
                    </div>
                  </div>
                  <div className="relative flex-1">
                    {lastReadSurahInfo ? (
                      <>
                        <p className="font-arabic text-2xl text-white/95" dir="rtl">{lastReadSurahInfo.name}</p>
                        <p className="mt-1 text-sm font-semibold">{lastReadSurahInfo.englishName}</p>
                        <p className="mt-0.5 text-xs text-white/60">{t('quran.ayah')} {lastReadAyah || 1}</p>
                      </>
                    ) : (
                      <p className="text-sm text-white/70">{t('home.startReading')}</p>
                    )}
                  </div>
                  <div className="relative mt-3 flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition-colors group-hover:bg-white/15">
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>{lastReadSurahInfo ? t('home.resume') : t('home.readQuran')}</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              </motion.section>

              <motion.section variants={fadeUp} initial="hidden" animate="show" className="h-full">
                <div className="flex h-full flex-col rounded-2xl border border-amber-200/60 bg-gradient-to-br from-[#fffdf7] to-[#fbf3e2] p-5 shadow-sm dark:border-amber-900/30 dark:from-[#1a1710] dark:to-[#14110b]">
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-stone-950 shadow-sm">
                      <Sun className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{t('home.readingGoal')}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {streak > 0 ? t('home.dayStreak', { count: streak }) : t('home.startStreak')}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-1 items-center gap-5">
                    <div className="relative h-20 w-20 flex-shrink-0">
                      <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                        <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-amber-200/70 dark:text-amber-900/40" />
                        <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${dailyGoal.percent}, 100`} className="text-amber-500 dark:text-amber-400" style={{ transition: 'stroke-dasharray 0.5s ease' }} />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-lg font-bold leading-none text-foreground">{dailyGoal.percent}%</span>
                        <span className="text-[9px] text-muted-foreground">{t('home.complete')}</span>
                      </div>
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-bold text-foreground">{dailyGoal.read}</span>
                        <span className="text-sm text-muted-foreground">/ {dailyGoal.goal}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-amber-100 dark:bg-amber-950/50">
                        <div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500" style={{ width: `${Math.min(dailyGoal.percent, 100)}%` }} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {dailyGoal.percent >= 100
                          ? t('home.goalComplete')
                          : t('home.versesToGo', { count: dailyGoal.goal - dailyGoal.read })}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.section>
            </div>

            {/* ── Quick access ── */}
            <motion.section variants={fadeUp} initial="hidden" animate="show" className="mb-5">
              <h2 className="mb-3 px-0.5 text-sm font-semibold text-foreground">{t('home.quickActions')}</h2>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
                <button
                  type="button"
                  onClick={() => setCurrentView('quran')}
                  className="group relative col-span-2 overflow-hidden rounded-2xl bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#0f766e] p-4 text-start text-white shadow-sm transition-all duration-200 hover:shadow-lg"
                >
                  <div className="islamic-pattern-star pointer-events-none absolute inset-0 opacity-15" />
                  <div className="pointer-events-none absolute -end-8 -top-10 h-28 w-28 rounded-full bg-emerald-300/15 blur-2xl" />
                  <div className="relative flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">{t('nav.quran')}</p>
                      <p className="truncate text-[11px] text-white/55">{t('home.readQuran')}</p>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-white/50 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>

                {quickActions.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        if (item.id === 'more') openSettings(null);
                        else setCurrentView(item.id);
                      }}
                      className={cn(
                        'group flex flex-col items-start gap-3 rounded-2xl border p-4 text-start shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md',
                        item.tone
                      )}
                    >
                      <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm', item.chip)}>
                        <Icon className="h-4.5 w-4.5" />
                      </span>
                      <span className={cn('text-sm font-semibold', item.text)}>{item.label}</span>
                      {item.sub && <span className="-mt-2 text-[10px] opacity-60">{item.sub}</span>}
                    </button>
                  );
                })}
              </div>
            </motion.section>

            {/* ── Calendar ── */}
            <motion.section variants={fadeUp} initial="hidden" animate="show">
              <MiniCalendar
                onOpen={() => setCurrentView('calendar')}
                hijriDayOffset={miniHijriOffset}
              />
            </motion.section>

            <LocationPickerDialog open={locationOpen} onOpenChange={setLocationOpen} />
          </div>
        </div>
      </div>
    </div>
  );
}
