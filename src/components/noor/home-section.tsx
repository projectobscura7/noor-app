'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Clock, Moon, Sun, BookOpen, Star, Compass, Library,
  TrendingUp, Calendar, ChevronRight, Heart, RefreshCw, Wifi, WifiOff,
  MapPin, Loader2, CalendarDays, Database
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { isFriday, gregorianToHijri, generateCalendarGrid } from '@/lib/hijri-date';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber } from '@/data/surahs';
import { useAppSettings } from '@/lib/app-settings';
import { usePrayerTimes } from '@/lib/use-prayer-times';
import { useLocalPrayerLog } from '@/lib/use-local-prayer-log';
import { useT } from '@/lib/i18n';

interface HomeSectionProps {
  onNavigate: (tab: 'prayer' | 'quran' | 'dhikr' | 'qibla' | 'books', view?: 'tracker' | 'calendar') => void;
  onNavigateToLocationSettings?: () => void;
}

export function HomeSection({ onNavigate, onNavigateToLocationSettings }: HomeSectionProps) {
  const t = useT();
  const { settings, currentMethod, detecting, updateSettings } = useAppSettings();
  const { timings: prayerTimes, nextPrayer, hijri: apiHijri, loading, source, refresh } = usePrayerTimes();
  const localHijri = gregorianToHijri(new Date());
  const hijri = apiHijri || { day: localHijri.day, month: localHijri.month, year: localHijri.year, formatted: localHijri.formatted };
  // Calibrate Hijri dates in mini-calendar
  const miniHijriOffset = useMemo(() => {
    if (!apiHijri) return 0;
    const apiDay = parseInt(apiHijri.day, 10);
    if (isNaN(apiDay)) return 0;
    let offset = apiDay - localHijri.day;
    if (offset > 15) offset -= 30;
    else if (offset < -15) offset += 30;
    return offset;
  }, [apiHijri, localHijri.day]);
  const [currentTime, setCurrentTime] = useState('');
  const { loaded: logsLoaded, getToday: getLocalToday, getStats } = useLocalPrayerLog();
  const [prayerStats, setPrayerStats] = useState({ today: 0, streak: 0 });
  const lastReadSurahNum = useQuranStore(s => s.lastReadSurah);
  const lastReadSurah = lastReadSurahNum ? getSurahByNumber(lastReadSurahNum) : null;

  const WEEK_DAYS = [t('home.weekDays.su'), t('home.weekDays.mo'), t('home.weekDays.tu'), t('home.weekDays.we'), t('home.weekDays.th'), t('home.weekDays.fr'), t('home.weekDays.sa')];
  const WEEKDAY_FULL_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
  const todayWeekday = useMemo(() => {
    const dayIndex = new Date().getDay();
    return t(`home.weekDaysFull.${WEEKDAY_FULL_KEYS[dayIndex]}`);
  }, [t]);
  const todayDate = new Date();
  const miniCalendarDays = useMemo(
    () => generateCalendarGrid(todayDate.getFullYear(), todayDate.getMonth(), {}, miniHijriOffset),
    [miniHijriOffset]
  );

  useEffect(() => {
    const update = () => {
      const now = new Date();
      if (settings.timeFormat24h) {
        setCurrentTime(now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
      } else {
        setCurrentTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }));
      }
    };
    update();
    const interval = setInterval(update, 30000);
    return () => clearInterval(interval);
  }, [settings.timeFormat24h]);

  useEffect(() => {
    if (!logsLoaded) return;
    const todayLog = getLocalToday();
    const todayCount = todayLog
      ? [todayLog.fajr, todayLog.dhuhr, todayLog.asr, todayLog.maghrib, todayLog.isha].filter(Boolean).length
      : 0;
    const weekStats = getStats(7);
    setPrayerStats({ today: todayCount, streak: weekStats.streak });
  }, [logsLoaded, getLocalToday, getStats]);

  const prayerIcons: Record<string, React.ReactNode> = {
    Fajr: <Moon className="w-4 h-4" />,
    Sunrise: <Sun className="w-4 h-4" />,
    Dhuhr: <Sun className="w-4 h-4" />,
    Asr: <Clock className="w-4 h-4" />,
    Maghrib: <Sun className="w-4 h-4" />,
    Isha: <Moon className="w-4 h-4" />,
  };

  // Time-of-day colors for each prayer card
  const prayerColors: Record<string, { bg: string; border: string; icon: string; text: string; gradient: string }> = {
    Fajr: {
      bg: 'bg-indigo-950/60 dark:bg-indigo-950/40',
      border: 'border-indigo-500/30',
      icon: 'text-indigo-300 dark:text-indigo-400',
      text: 'text-indigo-200 dark:text-indigo-300',
      gradient: 'from-indigo-950/80 via-indigo-900/40 to-transparent',
    },
    Sunrise: {
      bg: 'bg-orange-950/50 dark:bg-orange-950/30',
      border: 'border-orange-500/30',
      icon: 'text-orange-400 dark:text-orange-300',
      text: 'text-orange-300 dark:text-orange-200',
      gradient: 'from-orange-950/70 via-amber-900/30 to-transparent',
    },
    Dhuhr: {
      bg: 'bg-amber-950/40 dark:bg-amber-950/25',
      border: 'border-amber-500/30',
      icon: 'text-amber-400 dark:text-amber-300',
      text: 'text-amber-300 dark:text-amber-200',
      gradient: 'from-amber-950/60 via-yellow-900/30 to-transparent',
    },
    Asr: {
      bg: 'bg-sky-950/40 dark:bg-sky-950/25',
      border: 'border-sky-500/30',
      icon: 'text-sky-400 dark:text-sky-300',
      text: 'text-sky-300 dark:text-sky-200',
      gradient: 'from-sky-950/60 via-cyan-900/30 to-transparent',
    },
    Maghrib: {
      bg: 'bg-rose-950/50 dark:bg-rose-950/30',
      border: 'border-rose-500/30',
      icon: 'text-rose-400 dark:text-rose-300',
      text: 'text-rose-300 dark:text-rose-200',
      gradient: 'from-rose-950/70 via-pink-900/30 to-transparent',
    },
    Isha: {
      bg: 'bg-violet-950/60 dark:bg-violet-950/40',
      border: 'border-violet-500/30',
      icon: 'text-violet-300 dark:text-violet-400',
      text: 'text-violet-200 dark:text-violet-300',
      gradient: 'from-violet-950/80 via-purple-900/40 to-transparent',
    },
  };

  const quickActions = [
    { label: t('home.prayerTimes'), icon: <Clock className="w-5 h-5" />, tab: 'prayer' as const, color: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
    { label: t('home.readQuran'), icon: <BookOpen className="w-5 h-5" />, tab: 'quran' as const, color: 'bg-amber-500/10 text-amber-600 dark:text-amber-400' },
    { label: t('home.dhikrCounter'), icon: <Star className="w-5 h-5" />, tab: 'dhikr' as const, color: 'bg-purple-500/10 text-purple-600 dark:text-purple-400' },
    { label: t('nav.qibla'), icon: <Compass className="w-5 h-5" />, tab: 'qibla' as const, color: 'bg-rose-500/10 text-rose-600 dark:text-rose-400' },
    { label: t('home.bookLibrary'), icon: <Library className="w-5 h-5" />, tab: 'books' as const, color: 'bg-sky-500/10 text-sky-600 dark:text-sky-400' },
  ];

  if (!prayerTimes && !detecting) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // Location detection prompt
  if (detecting) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
        <div className="text-center">
          <p className="text-sm font-medium">{t('home.detectingLocation')}</p>
          <p className="text-xs text-muted-foreground mt-1">{t('home.findingPrayerTimes')}</p>
        </div>
      </div>
    );
  }

  const friday = isFriday(new Date());

  return (
    <div className="space-y-5">
      {/* Hero - Date & Greeting */}
      <div className="islamic-pattern rounded-2xl p-5 bg-gradient-to-br from-primary/5 via-transparent to-accent/5">
        <div className="flex items-start justify-between">
          <div className="space-y-1.5">
            <motion.p
              className="text-xs font-semibold uppercase tracking-[0.2em] bg-gradient-to-r from-accent via-amber-400 to-accent bg-clip-text text-transparent"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.5, ease: 'easeOut' }}
            >
              {todayWeekday}
            </motion.p>
            {friday ? (
              <motion.h2
                className="text-2xl font-bold tracking-tight text-gold-gradient"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.15, ease: 'easeOut' }}
              >
                {t('home.fridayGreeting')}
              </motion.h2>
            ) : (
              <motion.h2
                className="text-2xl font-bold tracking-tight bg-gradient-to-r from-primary via-emerald-400 to-teal-400 bg-clip-text text-transparent animate-gradient-shift"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.15, ease: 'easeOut' }}
              >
                {t('home.greeting')}
              </motion.h2>
            )}
            {settings.showHijriDate && (
              <button
                onClick={() => onNavigate('prayer', 'calendar')}
                className="flex items-center gap-2 hover:bg-muted/50 rounded-lg px-2 py-1 -ml-2 transition-colors group"
              >
                <Calendar className="w-3.5 h-3.5 text-accent group-hover:scale-110 transition-transform" />
                <p className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">{hijri.formatted}</p>
              </button>
            )}
            {!settings.showHijriDate && (
              <button
                onClick={() => onNavigate('prayer', 'calendar')}
                className="flex items-center gap-2 hover:bg-muted/50 rounded-lg px-2 py-1 -ml-2 transition-colors group"
                aria-label="Open prayer calendar"
              >
                <Calendar className="w-3.5 h-3.5 text-accent group-hover:scale-110 transition-transform" />
                <p className="text-xs text-muted-foreground group-hover:text-foreground transition-colors">{t('home.prayerCalendar')}</p>
              </button>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onNavigateToLocationSettings?.();
              }}
              className="flex items-center gap-1.5 mt-0.5 hover:bg-muted/50 rounded-lg px-2 py-1 -ml-2 transition-colors group/loc"
              aria-label="Change location"
            >
              <MapPin className="w-3 h-3 text-muted-foreground group-hover/loc:text-primary transition-colors" />
              <p className="text-xs text-muted-foreground group-hover/loc:text-foreground transition-colors">{settings.locationName}</p>
            </button>
          </div>
          <div className="text-right space-y-1">
            <p className="text-2xl font-mono font-bold text-primary">{currentTime}</p>
            <Badge variant="secondary" className="text-xs font-medium">
              <Heart className="w-3 h-3 mr-1 text-rose-500" />
              {prayerStats.today}/5 {t('home.prayed')}
            </Badge>
          </div>
        </div>
      </div>

      {/* Next Prayer Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        <Card className="prayer-glow overflow-hidden border-primary/20">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                  {nextPrayer ? (prayerIcons[nextPrayer.name] || <Clock className="w-5 h-5" />) : <Clock className="w-5 h-5" />}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium">{t('home.nextPrayer')}</p>
                  <p className="text-lg font-bold">{nextPrayer?.name || '—'}</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-mono font-bold text-primary">{nextPrayer?.time || '—'}</p>
                <p className="text-xs text-muted-foreground">{t('home.in')} {nextPrayer?.timeUntil || '—'}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* All Prayer Times */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold">{t('home.todaysPrayerTimes')}</h3>
          <div className="flex items-center gap-2">
            {source === 'api' && (
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium text-emerald-600 dark:text-emerald-400 border-emerald-500/30">
                <Wifi className="w-2.5 h-2.5 mr-0.5" />
                Live
              </Badge>
            )}
            {source === 'cache' && (
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium text-sky-600 dark:text-sky-400 border-sky-500/30">
                <Database className="w-2.5 h-2.5 mr-0.5" />
                Cached
              </Badge>
            )}
            {source === 'local' && (
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium text-amber-600 dark:text-amber-400 border-amber-500/30">
                <WifiOff className="w-2.5 h-2.5 mr-0.5" />
                Offline
              </Badge>
            )}
            {currentMethod && (
              <Badge variant="outline" className="text-[9px] px-1.5 py-0 font-medium">
                {currentMethod.shortName}
              </Badge>
            )}
            <button onClick={refresh} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Refresh">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              onClick={() => onNavigate('prayer')}
              className="text-xs text-primary font-medium flex items-center gap-0.5 hover:underline"
            >
              {t('home.viewDetails')} <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {prayerTimes && Object.entries(prayerTimes).map(([name, time], i) => {
            const isNext = nextPrayer?.name.toLowerCase() === name.toLowerCase();
            const colors = prayerColors[name] || prayerColors.Dhuhr;
            return (
              <motion.div
                key={name}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.05 * i }}
              >
                <Card className={`text-center p-3 transition-all border relative overflow-hidden ${isNext ? `${colors.border} ${colors.bg} ring-1 ${colors.border}` : `${colors.border}/50`}`}>
                  {/* Gradient background glow */}
                  <div className={`absolute inset-0 bg-gradient-to-b ${colors.gradient} pointer-events-none`} />
                  <div className="relative z-10">
                    <div className={`flex items-center justify-center mb-1 ${isNext ? colors.icon : 'text-muted-foreground'}`}>
                      {prayerIcons[name]}
                    </div>
                    <p className={`text-[10px] font-medium uppercase tracking-wider ${isNext ? colors.text : 'text-muted-foreground'}`}>{name}</p>
                    <p className={`text-sm font-bold mt-0.5 ${isNext ? colors.text : ''}`}>{time}</p>
                  </div>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Streak & Stats */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <div className="grid grid-cols-2 gap-3">
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-xs text-muted-foreground font-medium">{t('home.prayerStreak')}</span>
            </div>
            <p className="text-2xl font-bold">{prayerStats.streak} <span className="text-sm text-muted-foreground font-normal">{t('common.days')}</span></p>
          </Card>
          <Card className="p-4">
            <div className="flex items-center gap-2 mb-2">
              <BookOpen className="w-4 h-4 text-accent" />
              <span className="text-xs text-muted-foreground font-medium">{t('home.today')}</span>
            </div>
            <p className="text-2xl font-bold">{prayerStats.today}/5 <span className="text-sm text-muted-foreground font-normal">{t('home.prayers')}</span></p>
          </Card>
        </div>
      </motion.div>

      {/* Quick Actions */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25 }}
      >
        <h3 className="text-sm font-semibold mb-3">{t('home.quickActions')}</h3>
        <div className="grid grid-cols-5 gap-2">
          {quickActions.map((action, i) => (
            <motion.button
              key={action.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.05 * i }}
              onClick={() => onNavigate(action.tab)}
              className="flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-muted transition-colors group"
            >
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${action.color} group-hover:scale-105 transition-transform`}>
                {action.icon}
              </div>
              <span className="text-[10px] font-medium text-center leading-tight">{action.label}</span>
            </motion.button>
          ))}
        </div>
      </motion.div>

      {/* Mini Calendar */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.28 }}
      >
        <button
          onClick={() => onNavigate('prayer', 'calendar')}
          className="w-full text-left"
        >
          <Card className="overflow-hidden border-border hover:border-primary/30 transition-colors cursor-pointer">
            <CardContent className="p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-accent" />
                  <span className="text-xs font-semibold">
                    {todayDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
                  </span>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              {/* Week day headers */}
              <div className="grid grid-cols-7 gap-0.5 mb-1">
                {WEEK_DAYS.map(d => (
                  <div key={d} className={`text-center text-[9px] font-semibold ${
                    d === t('home.weekDays.fr') ? 'text-primary' : 'text-muted-foreground/60'
                  }`}>{d}</div>
                ))}
              </div>
              {/* Days grid */}
              <div className="grid grid-cols-7 gap-0.5">
                {miniCalendarDays.map((day, i) => (
                  <div
                    key={i}
                    className={`text-center py-0.5 rounded text-[10px] font-medium ${
                      !day.isCurrentMonth ? 'text-muted-foreground/25' :
                      day.isToday ? 'bg-primary text-primary-foreground' :
                      day.isFriday ? 'text-primary' : ''
                    }`}
                  >
                    {day.dayOfMonth}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </button>
      </motion.div>

      {/* Continue Reading */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
      >
        {lastReadSurah ? (
          <button
            onClick={() => onNavigate('quran')}
            className="w-full text-left"
          >
            <Card className="overflow-hidden border-primary/20 hover:border-primary/40 transition-colors cursor-pointer">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen className="w-4 h-4 text-primary" />
                  <span className="text-xs font-semibold text-primary">{t('home.continueReading')}</span>
                </div>
                <p className="text-sm font-semibold">{lastReadSurah.englishName}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {lastReadSurah.englishNameTranslation} — {lastReadSurah.numberOfAyahs} verses — Surah {lastReadSurah.number}
                </p>
              </CardContent>
            </Card>
          </button>
        ) : (
          <button
            onClick={() => onNavigate('quran')}
            className="w-full text-left"
          >
            <Card className="overflow-hidden border-accent/20 hover:border-accent/40 transition-colors cursor-pointer">
              <CardContent className="p-4">
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen className="w-4 h-4 text-accent" />
                  <span className="text-xs font-semibold text-accent">{t('home.readQuran')}</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  {t('home.tapToBrowse')}
                </p>
              </CardContent>
            </Card>
          </button>
        )}
      </motion.div>
    </div>
  );
}