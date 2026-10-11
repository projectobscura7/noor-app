'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft, ChevronRight, Star, Moon,
  Sun, Clock, Check, Info, CalendarDays
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  generateCalendarGrid, gregorianToHijri, addHijriDays,
  type CalendarDay, type IslamicEvent, HIJRI_MONTHS_EN, HIJRI_MONTHS_AR
} from '@/lib/hijri-date';
import { getPrayerTimes as calcPrayerTimes, type PrayerTimes } from '@/lib/prayer-times';
import { useT } from '@/lib/i18n';
import { useIslamicEvents } from '@/hooks/useIslamicEvents';

interface PrayerLogMap {
  [date: string]: { fajr: boolean; dhuhr: boolean; asr: boolean; maghrib: boolean; isha: boolean };
}

interface PrayerCalendarProps {
  prayerLogs: PrayerLogMap;
  hijriDayOffset?: number;
}

const GREGORIAN_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function PrayerCalendar({ prayerLogs, hijriDayOffset = 0 }: PrayerCalendarProps) {
  const t = useT();
  const { events: islamicEvents } = useIslamicEvents();
  const WEEK_DAYS = [
    t('home.weekDays.su'), t('home.weekDays.mo'), t('home.weekDays.tu'),
    t('home.weekDays.we'), t('home.weekDays.th'), t('home.weekDays.fr'), t('home.weekDays.sa'),
  ];

  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());
  const [selectedDay, setSelectedDay] = useState<CalendarDay | null>(null);
  const [selectedPrayerTimes, setSelectedPrayerTimes] = useState<PrayerTimes | null>(null);

  const calendarDays = useMemo(
    () => generateCalendarGrid(viewYear, viewMonth, prayerLogs, hijriDayOffset, islamicEvents),
    [viewYear, viewMonth, prayerLogs, hijriDayOffset, islamicEvents]
  );

  // Compute the Hijri month(s) spanned by this Gregorian month dynamically
  const hijriRange = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const last = new Date(viewYear, viewMonth + 1, 0);
    const hFirstRaw = gregorianToHijri(first);
    const hLastRaw = gregorianToHijri(last);
    const hFirst = addHijriDays(hFirstRaw.day, hFirstRaw.month, hFirstRaw.year, hijriDayOffset);
    const hLast = addHijriDays(hLastRaw.day, hLastRaw.month, hLastRaw.year, hijriDayOffset);

    const getMonthName = (m: number) => HIJRI_MONTHS_EN[m - 1] || '';
    const getMonthNameAr = (m: number) => HIJRI_MONTHS_AR[m - 1] || '';

    if (hFirst.month === hLast.month && hFirst.year === hLast.year) {
      return {
        label: `${getMonthNameAr(hFirst.month)} ${getMonthName(hFirst.month)} ${hFirst.year} AH`,
        sublabel: `${hFirst.day} – ${hLast.day} ${getMonthName(hFirst.month)}`,
        first: hFirst,
        last: hLast,
      };
    }

    const sameYear = hFirst.year === hLast.year;
    if (sameYear) {
      return {
        label: `${getMonthNameAr(hFirst.month)} – ${getMonthNameAr(hLast.month)} ${hFirst.year} AH`,
        sublabel: `${getMonthName(hFirst.month)} ${hFirst.day} – ${getMonthName(hLast.month)} ${hLast.day}`,
        first: hFirst,
        last: hLast,
      };
    }
    return {
      label: `${getMonthName(hFirst.month)} ${hFirst.year} – ${getMonthName(hLast.month)} ${hLast.year} AH`,
      sublabel: `${getMonthName(hFirst.month)} ${hFirst.day} – ${getMonthName(hLast.month)} ${hLast.day}`,
      first: hFirst,
      last: hLast,
    };
  }, [viewYear, viewMonth, hijriDayOffset]);

  // Today's Hijri date for the header badge (calibrated)
  const todayHijri = useMemo(() => {
    const h = gregorianToHijri(new Date());
    if (hijriDayOffset === 0) return h;
    const adjusted = addHijriDays(h.day, h.month, h.year, hijriDayOffset);
    return {
      ...h,
      day: adjusted.day,
      month: adjusted.month,
      year: adjusted.year,
      monthName: HIJRI_MONTHS_EN[adjusted.month - 1] || 'Unknown',
      monthNameAr: HIJRI_MONTHS_AR[adjusted.month - 1] || '',
      formatted: `${adjusted.day} ${HIJRI_MONTHS_EN[adjusted.month - 1]} ${adjusted.year} AH`,
    };
  }, [hijriDayOffset]);

  const prevMonth = useCallback(() => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  }, [viewMonth]);

  const nextMonth = useCallback(() => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  }, [viewMonth]);

  const goToToday = useCallback(() => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  }, []);

const handleDayClick = useCallback((day: CalendarDay) => {
      setSelectedDay(day);
      const times = calcPrayerTimes({ date: day.date });
      setSelectedPrayerTimes(times);
    }, []);

  const getPrayerCount = useCallback((date: Date): number => {
    const dateStr = date.toISOString().split('T')[0];
    const log = prayerLogs[dateStr];
    if (!log) return -1;
    return [log.fajr, log.dhuhr, log.asr, log.maghrib, log.isha].filter(Boolean).length;
  }, [prayerLogs]);

  const getPrayerColor = useCallback((date: Date): string => {
    const count = getPrayerCount(date);
    if (count < 0) return '';
    if (count === 5) return 'bg-primary text-primary-foreground';
    if (count >= 3) return 'bg-primary/60 text-primary-foreground';
    if (count >= 1) return 'bg-primary/25 text-primary';
    return 'bg-destructive/20 text-destructive';
  }, [getPrayerCount]);

  const monthStats = useMemo(() => {
    let totalDays = 0, perfectDays = 0, partialDays = 0;
    calendarDays.forEach(day => {
      if (!day.isCurrentMonth) return;
      totalDays++;
      const count = getPrayerCount(day.date);
      if (count === 5) perfectDays++;
      else if (count >= 1) partialDays++;
    });
    return { totalDays, perfectDays, partialDays };
  }, [calendarDays, getPrayerCount]);

  const eventsInMonth = useMemo(() => {
    const events: (IslamicEvent & { day: number })[] = [];
    calendarDays.forEach(day => {
      if (!day.isCurrentMonth) return;
      day.events.forEach(event => {
        events.push({ ...event, day: day.dayOfMonth });
      });
    });
    return events.sort((a, b) => a.day - b.day);
  }, [calendarDays]);

  // Helper to get proper Gregorian month name for any date
  const getGregorianLabel = (day: CalendarDay) => {
    const m = day.date.getMonth();
    return `${GREGORIAN_MONTHS[m]} ${day.dayOfMonth}, ${day.date.getFullYear()}`;
  };

  return (
    <div className="space-y-4">
      {/* Calendar Header */}
      <Card className="p-4">
        <div className="flex items-center justify-between mb-4">
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={prevMonth}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <div className="text-center">
            <h3 className="text-sm font-bold">{GREGORIAN_MONTHS[viewMonth]} {viewYear}</h3>
            <p className="text-xs text-primary font-medium">{hijriRange.label}</p>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={goToToday} className="text-xs h-7">
              {t('common.today')}
            </Button>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={nextMonth}>
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Today's Hijri badge */}
        <div className="flex items-center justify-center gap-2 mb-3">
          <Badge variant="outline" className="text-[10px] font-medium px-2 py-0.5 border-primary/30 text-primary">
            <CalendarDays className="w-3 h-3 mr-1" />
            {todayHijri.formatted}
          </Badge>
        </div>

        {/* Week Day Headers */}
        <div className="grid grid-cols-7 gap-0.5 mb-1.5">
          {WEEK_DAYS.map((day, idx) => (
            <div
              key={idx}
              className={`text-center text-[11px] font-semibold py-2 rounded-md ${
                idx === 5 ? 'text-primary bg-primary/5' : idx === 0 ? 'text-rose-500 bg-rose-50 dark:bg-rose-950/20' : 'text-muted-foreground'
              }`}
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-[3px]">
          {calendarDays.map((day, i) => {
            const prayerColor = day.isCurrentMonth ? getPrayerColor(day.date) : '';
            const hasEvents = day.events.length > 0;
            const hasPrayerData = getPrayerCount(day.date) >= 0;

            return (
              <motion.button
                key={i}
                initial={false}
                whileTap={{ scale: 0.92 }}
                onClick={() => handleDayClick(day)}
                className={`relative flex flex-col items-center justify-center p-1 min-h-[50px] sm:min-h-[58px] rounded-lg transition-colors
                  ${!day.isCurrentMonth ? 'opacity-30' : 'hover:bg-muted'}
                  ${day.isToday ? 'ring-2 ring-primary ring-offset-1 ring-offset-background' : ''}
                  ${day.isFriday && day.isCurrentMonth ? 'bg-primary/3' : ''}
                `}
              >
                {/* Gregorian day */}
                <span className={`text-[13px] font-bold leading-tight ${day.isToday ? 'text-primary' : ''}`}>
                  {day.dayOfMonth}
                </span>

                {/* Hijri day */}
                <span className={`text-[9px] leading-tight ${
                  day.isFriday ? 'text-primary font-semibold' : 'text-muted-foreground'
                }`}>
                  {day.hijriDay}
                </span>

                {/* Hijri month indicator when it changes within the view */}
                {day.isCurrentMonth && i > 0 && calendarDays[i - 1].isCurrentMonth && day.hijriMonth !== calendarDays[i - 1].hijriMonth && (
                  <div className="absolute top-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-primary" />
                )}

                {/* Event dots */}
                {hasEvents && (
                  <div className="flex gap-0.5 mt-0.5">
                    {day.events.slice(0, 2).map((event, j) => (
                      <div
                        key={j}
                        className={`w-1.5 h-1.5 rounded-full ${event.color}`}
                        title={event.name}
                      />
                    ))}
                  </div>
                )}

                {/* Prayer completion indicator */}
                {day.isCurrentMonth && hasPrayerData && (
                  <div className={`absolute bottom-0.5 left-1/2 -translate-x-1/2 w-4 h-[3px] rounded-full ${prayerColor}`} />
                )}
              </motion.button>
            );
          })}
        </div>
      </Card>

      {/* Legend */}
      <Card className="p-3">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">Legend</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
            <span className="text-[10px] text-muted-foreground">Eid</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            <span className="text-[10px] text-muted-foreground">Holy Day</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-sky-500" />
            <span className="text-[10px] text-muted-foreground">Notable</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-1 rounded-full bg-primary" />
            <span className="text-[10px] text-muted-foreground">All 5 prayed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-1 rounded-full bg-primary/60" />
            <span className="text-[10px] text-muted-foreground">3-4 prayed</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-5 h-1 rounded-full bg-destructive/20" />
            <span className="text-[10px] text-muted-foreground">Missed</span>
          </div>
        </div>
      </Card>

      {/* Monthly Stats */}
      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3 text-center">
          <p className="text-lg font-bold text-primary">{monthStats.perfectDays}</p>
          <p className="text-[10px] text-muted-foreground">Perfect Days</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-lg font-bold text-accent">{monthStats.partialDays}</p>
          <p className="text-[10px] text-muted-foreground">Partial Days</p>
        </Card>
        <Card className="p-3 text-center">
          <p className="text-lg font-bold">{eventsInMonth.length}</p>
          <p className="text-[10px] text-muted-foreground">Events</p>
        </Card>
      </div>

      {/* Events in this month */}
      {eventsInMonth.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
            <Star className="w-4 h-4 text-accent" />
            Islamic Events This Month
          </h3>
          <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar">
            {eventsInMonth.map((event, i) => (
              <Card key={i} className="p-2.5">
                <div className="flex items-start gap-2.5">
                  <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${event.color}`} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold">{event.name}</span>
                      <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                        {GREGORIAN_MONTHS[viewMonth]} {event.day}
                      </Badge>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{event.description}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Day Detail Dialog */}
      <Dialog open={!!selectedDay} onOpenChange={() => setSelectedDay(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="text-center">
              {selectedDay && (
                <>
                  <span className="text-primary">{selectedDay.hijriDay} {selectedDay.hijriMonthName} {selectedDay.hijriYear} AH</span>
                  <br />
                  <span className="text-sm font-normal text-muted-foreground">
                    {WEEK_DAYS[selectedDay.date.getDay()]}, {getGregorianLabel(selectedDay)}
                  </span>
                </>
              )}
            </DialogTitle>
          </DialogHeader>

          {selectedDay && (
            <div className="space-y-4">
              {/* Events */}
              {selectedDay.events.length > 0 && (
                <div className="space-y-2">
                  {selectedDay.events.map((event, i) => (
                    <div key={i} className="flex items-start gap-2 p-2.5 rounded-xl bg-muted/50">
                      <div className={`w-3 h-3 rounded-full mt-0.5 shrink-0 ${event.color}`} />
                      <div>
                        <p className="text-sm font-semibold">{event.name}</p>
                        <p className="text-[10px] text-muted-foreground">{event.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {selectedDay.isFriday && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl bg-primary/5">
                  <Info className="w-4 h-4 text-primary" />
                  <p className="text-xs font-medium text-primary">Jumu&apos;ah (Friday Prayer)</p>
                </div>
              )}

              {/* Prayer Times for this date */}
              {selectedPrayerTimes && (
                <div>
                  <p className="text-xs font-semibold mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Prayer Times
                  </p>
                  <div className="space-y-1.5">
                    {[
                      { name: 'Fajr', time: selectedPrayerTimes.fajr, icon: <Moon className="w-3.5 h-3.5" /> },
                      { name: 'Sunrise', time: selectedPrayerTimes.sunrise, icon: <Sun className="w-3.5 h-3.5" /> },
                      { name: 'Dhuhr', time: selectedPrayerTimes.dhuhr, icon: <Sun className="w-3.5 h-3.5" /> },
                      { name: 'Asr', time: selectedPrayerTimes.asr, icon: <Clock className="w-3.5 h-3.5" /> },
                      { name: 'Maghrib', time: selectedPrayerTimes.maghrib, icon: <Sun className="w-3.5 h-3.5" /> },
                      { name: 'Isha', time: selectedPrayerTimes.isha, icon: <Moon className="w-3.5 h-3.5" /> },
                    ].map(prayer => (
                      <div key={prayer.name} className="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-muted/50">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          {prayer.icon}
                          <span className="text-xs">{prayer.name}</span>
                        </div>
                        <span className="text-xs font-mono font-semibold">{prayer.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Prayer log for this date */}
              {(() => {
                const dateStr = selectedDay.date.toISOString().split('T')[0];
                const log = prayerLogs[dateStr];
                if (!log) return null;
                const count = [log.fajr, log.dhuhr, log.asr, log.maghrib, log.isha].filter(Boolean).length;
                return (
                  <div className="p-3 rounded-xl bg-primary/5">
                    <p className="text-xs font-semibold mb-1.5">Prayer Completion</p>
                    <div className="flex items-center gap-1.5">
                      {(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const).map(p => (
                        <div
                          key={p}
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-[10px] font-bold ${
                            log[p] ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground/40'
                          }`}
                        >
                          {log[p] ? <Check className="w-3.5 h-3.5" /> : '—'}
                        </div>
                      ))}
                      <span className="text-xs font-bold text-primary ml-auto">{count}/5</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}