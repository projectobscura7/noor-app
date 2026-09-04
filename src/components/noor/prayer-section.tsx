'use client';

import { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid,
} from 'recharts';
import {
  Moon, Sun, Clock, Check, CheckCircle2, Circle,
  TrendingUp, CalendarDays, ListChecks, Calendar,
  RefreshCw, Wifi, WifiOff
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { gregorianToHijri, getHijriMonthLength, addHijriDays, HIJRI_MONTHS_EN } from '@/lib/hijri-date';
import { PrayerCalendar } from '@/components/noor/prayer-calendar';
import { useAppSettings } from '@/lib/app-settings';
import { usePrayerTimes } from '@/lib/use-prayer-times';
import { toast } from 'sonner';
import { useLocalPrayerLog } from '@/lib/use-local-prayer-log';
import { useT } from '@/lib/i18n';

interface PrayerLog {
  id: string;
  date: string;
  fajr: boolean;
  dhuhr: boolean;
  asr: boolean;
  maghrib: boolean;
  isha: boolean;
  sunnah: number;
  quranPages: number;
}

interface PrayerSectionProps {
  initialView?: 'tracker' | 'calendar';
  onViewChange?: (view: 'tracker' | 'calendar') => void;
}

export function PrayerSection({ initialView = 'tracker', onViewChange }: PrayerSectionProps) {
  const [view, setView] = useState<'tracker' | 'calendar'>(initialView);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);
  const t = useT();
  const { settings, currentMethod, detecting } = useAppSettings();
  const { timings: prayerTimes, nextPrayer, hijri: apiHijri, loading, source, refresh } = usePrayerTimes();
  const { loaded, getToday, getRange, getStats, upsert } = useLocalPrayerLog();

  const today = new Date().toISOString().split('T')[0];
  const localHijri = useMemo(() => gregorianToHijri(new Date()), []);

  // Calibrate Hijri dates: compute offset between API and local calculation
  const hijriDayOffset = useMemo(() => {
    if (!apiHijri) return 0;
    const apiDay = parseInt(apiHijri.day, 10);
    if (isNaN(apiDay)) return 0;
    // Offset = API Hijri day - local Hijri day (for the same Gregorian date)
    let offset = apiDay - localHijri.day;
    // Handle month boundary rollover
    if (offset > 15) {
      offset -= getHijriMonthLength(localHijri.month, localHijri.year);
    } else if (offset < -15) {
      offset += getHijriMonthLength(localHijri.month, localHijri.year);
    }
    return offset;
  }, [apiHijri, localHijri.day, localHijri.month, localHijri.year]);

  // Calibrated Hijri date for display
  const hijri = useMemo(() => {
    if (hijriDayOffset === 0) return localHijri;
    const adjusted = addHijriDays(localHijri.day, localHijri.month, localHijri.year, hijriDayOffset);
    return {
      ...localHijri,
      day: adjusted.day,
      month: adjusted.month,
      year: adjusted.year,
      monthName: HIJRI_MONTHS_EN[adjusted.month - 1] || 'Unknown',
      formatted: `${adjusted.day} ${HIJRI_MONTHS_EN[adjusted.month - 1]} ${adjusted.year} AH`,
    };
  }, [localHijri, hijriDayOffset]);

  const todayLog = useMemo(() => (loaded ? getToday() : null), [loaded, getToday]);
  const weeklyLogs = useMemo(() => (loaded ? getRange(7) : []), [loaded, getRange]);

  // Chart data: oldest → newest with localized day labels
  const weeklyChartData = useMemo(() => {
    const dayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    return [...weeklyLogs].reverse().map(log => {
      const d = new Date(log.date + 'T00:00:00');
      return {
        day: t(`prayer.weekDays.${dayKeys[d.getDay()]}`),
        fajr: log.fajr ? 1 : 0,
        dhuhr: log.dhuhr ? 1 : 0,
        asr: log.asr ? 1 : 0,
        maghrib: log.maghrib ? 1 : 0,
        isha: log.isha ? 1 : 0,
      };
    });
  }, [weeklyLogs, t]);
  const monthlyLogs = useMemo(() => (loaded ? getRange(30) : []), [loaded, getRange]);
  const stats = useMemo(() => (loaded ? getStats(7) : { total: 0, fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0, streak: 0 }), [loaded, getStats]);

  const togglePrayer = async (prayer: string) => {
    const updated = todayLog ? !todayLog[prayer as keyof PrayerLog] : true;
    upsert(today, { [prayer]: updated } as Partial<PrayerLog>);
    toast.success(`${prayer.charAt(0).toUpperCase() + prayer.slice(1)} ${updated ? t('prayer.markedAsPrayed') : t('prayer.unmarked')}`);
  };

  const prayerLogMap = useMemo(() => {
    const map: Record<string, { fajr: boolean; dhuhr: boolean; asr: boolean; maghrib: boolean; isha: boolean }> = {};
    [...weeklyLogs, ...monthlyLogs].forEach(log => {
      map[log.date] = { fajr: log.fajr, dhuhr: log.dhuhr, asr: log.asr, maghrib: log.maghrib, isha: log.isha };
    });
    return map;
  }, [weeklyLogs, monthlyLogs]);

  // Time-of-day colors for each prayer
  const prayerColorMap: Record<string, { bg: string; border: string; icon: string; text: string }> = {
    Fajr:    { bg: 'bg-indigo-500/10 dark:bg-indigo-500/15', border: 'border-indigo-500/25', icon: 'text-indigo-500 dark:text-indigo-400', text: 'text-indigo-600 dark:text-indigo-300' },
    Sunrise: { bg: 'bg-orange-500/10 dark:bg-orange-500/15', border: 'border-orange-500/25', icon: 'text-orange-500 dark:text-orange-400', text: 'text-orange-600 dark:text-orange-300' },
    Dhuhr:   { bg: 'bg-amber-500/10 dark:bg-amber-500/15', border: 'border-amber-500/25', icon: 'text-amber-500 dark:text-amber-400', text: 'text-amber-600 dark:text-amber-300' },
    Asr:     { bg: 'bg-sky-500/10 dark:bg-sky-500/15', border: 'border-sky-500/25', icon: 'text-sky-500 dark:text-sky-400', text: 'text-sky-600 dark:text-sky-300' },
    Maghrib: { bg: 'bg-rose-500/10 dark:bg-rose-500/15', border: 'border-rose-500/25', icon: 'text-rose-500 dark:text-rose-400', text: 'text-rose-600 dark:text-rose-300' },
    Isha:    { bg: 'bg-violet-500/10 dark:bg-violet-500/15', border: 'border-violet-500/25', icon: 'text-violet-500 dark:text-violet-400', text: 'text-violet-600 dark:text-violet-300' },
  };

  const prayerList = prayerTimes ? [
    { key: 'fajr', name: 'Fajr', icon: <Moon className="w-4 h-4" />, time: prayerTimes.fajr },
    { key: 'sunrise', name: 'Sunrise', icon: <Sun className="w-4 h-4" />, time: prayerTimes.sunrise },
    { key: 'dhuhr', name: 'Dhuhr', icon: <Sun className="w-4 h-4" />, time: prayerTimes.dhuhr },
    { key: 'asr', name: 'Asr', icon: <Clock className="w-4 h-4" />, time: prayerTimes.asr },
    { key: 'maghrib', name: 'Maghrib', icon: <Sun className="w-4 h-4" />, time: prayerTimes.maghrib },
    { key: 'isha', name: 'Isha', icon: <Moon className="w-4 h-4" />, time: prayerTimes.isha },
  ] : [];

  const todayCount = todayLog ? [todayLog.fajr, todayLog.dhuhr, todayLog.asr, todayLog.maghrib, todayLog.isha].filter(Boolean).length : 0;

  if (detecting) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-muted-foreground">{t('home.detectingLocation')}</p>
      </div>
    );
  }

  if (!prayerTimes) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header with view toggle */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">{t('prayer.title')}</h2>
          <div className="flex items-center gap-1.5">
            {settings.showHijriDate && <p className="text-xs text-muted-foreground">{hijri.formatted}</p>}
            {currentMethod && <p className="text-xs text-muted-foreground"> · {currentMethod.shortName}</p>}
            {source === 'api' && <Wifi className="w-3 h-3 text-emerald-500" />}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={refresh} className="text-muted-foreground hover:text-foreground transition-colors" aria-label="Refresh">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <div className="flex items-center bg-muted rounded-lg p-0.5">
            <button
              onClick={() => { setView('tracker'); onViewChange?.('tracker'); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                view === 'tracker' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              {t('prayer.tracker')}
            </button>
            <button
              onClick={() => { setView('calendar'); onViewChange?.('calendar'); }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                view === 'calendar' ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              {t('prayer.calendar')}
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {view === 'tracker' ? (
          <motion.div
            key="tracker"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 10 }}
            className="space-y-5"
          >
            {/* Progress */}
            <Card className="p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium">{t('prayer.todaysProgress')}</span>
                <span className="text-sm font-bold text-primary">{Math.round((todayCount / 5) * 100)}%</span>
              </div>
              <Progress value={(todayCount / 5) * 100} className="h-2" />
            </Card>

            {/* Prayer List */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {prayerList.map((prayer, i) => {
                const isTrackable = prayer.key !== 'sunrise';
                const isPrayed = isTrackable && todayLog?.[prayer.key as keyof PrayerLog];
                const isNext = nextPrayer?.name.toLowerCase() === prayer.name.toLowerCase();
                const pc = prayerColorMap[prayer.name];

                const cardBorder = pc?.border || '';
                const cardBg = isPrayed ? 'bg-primary/5' : isNext ? (pc?.bg || '') : '';
                const iconBg = isPrayed ? 'bg-primary/15 text-primary' : (pc?.bg || '') + ' ' + (pc?.icon || '');
                const nameClass = isPrayed ? 'line-through text-muted-foreground' : isNext ? (pc?.text || '') : '';
                const badgeClass = 'text-[9px] px-1.5 py-0 border-0 ' + (pc?.bg || '') + ' ' + (pc?.text || '');

                return (
                  <motion.div
                    key={prayer.key}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.05 * i }}
                  >
                    <Card className={cardBorder + ' ' + cardBg + ' h-full'}>
                      <CardContent className="p-2.5 lg:p-3 flex flex-col items-center gap-1.5 text-center">
                        <div className={'w-9 h-9 lg:w-10 lg:h-10 rounded-xl flex items-center justify-center ' + iconBg}>
                          {isPrayed ? <Check className="w-3.5 h-3.5" /> : prayer.icon}
                        </div>
                        <div>
                          <div className="flex items-center justify-center gap-1 flex-wrap">
                            <p className={'font-semibold text-xs lg:text-sm ' + nameClass}>{prayer.name}</p>
                            {isNext && <Badge className={badgeClass}>NEXT</Badge>}
                          </div>
                          <p className="text-[10px] lg:text-xs text-muted-foreground">{prayer.time}</p>
                        </div>
                        {isTrackable && (
                          <button
                            onClick={() => togglePrayer(prayer.key)}
                            className="w-7 h-7 rounded-full flex items-center justify-center transition-all hover:scale-110"
                            aria-label={'Toggle ' + prayer.name}
                          >
                            {isPrayed ? (
                              <CheckCircle2 className="w-5 h-5 text-primary" />
                            ) : (
                              <Circle className="w-5 h-5 text-muted-foreground/40 hover:text-muted-foreground" />
                            )}
                          </button>
                        )}
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </div>

            {/* Weekly Stats */}
            <div>
              <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-primary" />
                {t('prayer.sevenDayOverview')}
              </h3>
              <div className="grid grid-cols-7 gap-1.5">
                {[t('prayer.weekDays.mon'), t('prayer.weekDays.tue'), t('prayer.weekDays.wed'), t('prayer.weekDays.thu'), t('prayer.weekDays.fri'), t('prayer.weekDays.sat'), t('prayer.weekDays.sun')].map((day, i) => {
                  const log = weeklyLogs[i];
                  const count = log ? [log.fajr, log.dhuhr, log.asr, log.maghrib, log.isha].filter(Boolean).length : 0;
                  return (
                    <div key={i} className="flex flex-col items-center gap-1">
                      <span className="text-[10px] text-muted-foreground font-medium">{day}</span>
                      <div className="w-full aspect-square rounded-lg bg-muted flex items-center justify-center relative overflow-hidden">
                        <div
                          className="absolute bottom-0 left-0 right-0 bg-primary/20 rounded-b-lg transition-all"
                          style={{ height: `${(count / 5) * 100}%` }}
                        />
                        <span className="text-xs font-bold relative z-10">{count}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weekly stacked chart */}
            {weeklyChartData.length > 0 && (
              <Card className="p-3">
                <ResponsiveContainer width="100%" height={180}>
                  <BarChart data={weeklyChartData} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" opacity={0.08} vertical={false} />
                    <XAxis dataKey="day" tick={{ fontSize: 11 }} stroke="currentColor" opacity={0.4} />
                    <YAxis tick={{ fontSize: 10 }} stroke="currentColor" opacity={0.4} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, fontSize: 12 }}
                      labelStyle={{ fontWeight: 600 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="fajr" name="Fajr" stackId="p" fill="#f59e0b" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="dhuhr" name="Dhuhr" stackId="p" fill="#facc15" />
                    <Bar dataKey="asr" name="Asr" stackId="p" fill="#10b981" />
                    <Bar dataKey="maghrib" name="Maghrib" stackId="p" fill="#6366f1" />
                    <Bar dataKey="isha" name="Isha" stackId="p" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* Streak */}
            <Card className="p-4 bg-gradient-to-r from-primary/5 to-accent/5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
                    <CalendarDays className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold">{t('home.prayerStreak')}</p>
                    <p className="text-xs text-muted-foreground">{t('prayer.consecutivePrayers')}</p>
                  </div>
                </div>
                <p className="text-3xl font-bold text-primary">{stats.streak}</p>
              </div>
            </Card>
          </motion.div>
        ) : (
          <motion.div
            key="calendar"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
          >
            <PrayerCalendar prayerLogs={prayerLogMap} hijriDayOffset={hijriDayOffset} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}