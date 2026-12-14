'use client';

import { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock, Moon, Star,
  Sunrise, Sun, Sunset,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useAppSettings } from '@/lib/app-settings';
import { getTimeZoneOffsetHours } from '@/lib/timezone';
import { usePrayerTimes } from '@/hooks/use-prayer-times';
import { getPrayerTimes, formatPrayerTime, type PrayerTimes } from '@/lib/prayer-times';
import {
  generateCalendarGrid,
  getHijriForDate,
  type CalendarDay,
} from '@/lib/hijri-date';
import {
  GREGORIAN_MONTH_KEYS,
  formatGregorianFull,
  formatGregorianMonth,
  formatGregorianShort,
  formatHijriMonthSpan,
  fromLocalDateKey,
  getHijriDayOffset,
  isSameLocalDay,
} from '@/lib/calendar';
import { useIslamicEvents } from '@/hooks/useIslamicEvents';
import { getEventColorProps } from '@/lib/event-color';
import { useToday } from '@/hooks/use-today';
import { useT, useLocaleInfo } from '@/lib/i18n';

const WEEKDAY_KEYS = [
  'home.weekDays.su', 'home.weekDays.mo', 'home.weekDays.tu',
  'home.weekDays.we', 'home.weekDays.th', 'home.weekDays.fr',
  'home.weekDays.sa',
] as const;

const WEEKDAY_FULL_KEYS = [
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday',
] as const;

const NO_PRAYER_LOGS = {};

const PRAYER_ROWS: { key: keyof PrayerTimes; nameKey: string; Icon: typeof Sun }[] = [
  { key: 'fajr', nameKey: 'prayer.names.fajr', Icon: Moon },
  { key: 'sunrise', nameKey: 'prayer.names.sunrise', Icon: Sunrise },
  { key: 'dhuhr', nameKey: 'prayer.names.dhuhr', Icon: Sun },
  { key: 'asr', nameKey: 'prayer.names.asr', Icon: Clock },
  { key: 'maghrib', nameKey: 'prayer.names.maghrib', Icon: Sunset },
  { key: 'isha', nameKey: 'prayer.names.isha', Icon: Moon },
];

function CalendarSkeleton() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6">
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="mt-4 h-96 w-full rounded-2xl" />
      <Skeleton className="mt-4 h-40 w-full rounded-2xl" />
    </div>
  );
}

/** Event color may be a Tailwind class (seed) or hex (admin form). */
function EventDot({ color, className = 'h-1.5 w-1.5' }: { color: string; className?: string }) {
  const { className: colorClass, style } = getEventColorProps(color);
  return <span aria-hidden="true" className={`${className} shrink-0 rounded-full ${colorClass}`} style={style} />;
}

export default function CalendarView() {
  const t = useT();
  const locale = useLocaleInfo().code;
  const months = GREGORIAN_MONTH_KEYS.map((key) => t(`calendar.months.${key}`));
  const weekdaysFull = WEEKDAY_FULL_KEYS.map((key) => t(`home.weekDaysFull.${key}`));
  const { settings, hydrated, currentMethod } = useAppSettings();
  const { hijri: apiHijri, hijriDate } = usePrayerTimes();
  const { events } = useIslamicEvents();

  const today = useToday();
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const detailRef = useRef<HTMLDivElement | null>(null);

  // Align the local Hijri calculation with the date the prayer API reports
  // (the home Hijri card), so both screens show the same day. The offset is
  // measured against the API's own date, so a stale response cannot shift it.
  const hijriOffset = useMemo(() => {
    const apiDate = hijriDate ? fromLocalDateKey(hijriDate) : null;
    return getHijriDayOffset(apiHijri, apiDate ?? undefined);
  }, [apiHijri, hijriDate]);

  const calendarDays = useMemo(
    () => generateCalendarGrid(viewYear, viewMonth, NO_PRAYER_LOGS, hijriOffset, events),
    [viewYear, viewMonth, hijriOffset, events, today]
  );

  const selectedDay =
    calendarDays.find((day) => isSameLocalDay(day.date, selectedDate)) ??
    calendarDays.find((day) => day.isToday) ??
    calendarDays[0];

  const selectedHijri = useMemo(
    () => getHijriForDate(selectedDay.date, hijriOffset),
    [selectedDay.date, hijriOffset]
  );

  const prayerTimes = useMemo(() => {
    // DST depends on the selected day, not just the current offset.
    const timezone =
      getTimeZoneOffsetHours(settings.timezoneName, selectedDay.date) ??
      settings.timezone;
    return getPrayerTimes({
      date: selectedDay.date,
      latitude: settings.latitude,
      longitude: settings.longitude,
      timezone,
      methodId: settings.methodId,
      asrMethod: settings.asrMethod,
    });
  }, [
    selectedDay.date,
    settings.latitude,
    settings.longitude,
    settings.timezone,
    settings.timezoneName,
    settings.methodId,
    settings.asrMethod,
  ]);

  const monthEvents = useMemo(() => {
    const rows: { day: CalendarDay; event: CalendarDay['events'][number] }[] = [];
    for (const day of calendarDays) {
      if (!day.isCurrentMonth) continue;
      for (const event of day.events) rows.push({ day, event });
    }
    return rows.sort((a, b) => a.day.dayOfMonth - b.day.dayOfMonth);
  }, [calendarDays]);

  const viewDate = new Date(viewYear, viewMonth, 1);
  const hijriSpan = formatHijriMonthSpan(viewYear, viewMonth, hijriOffset);
  const weekdayFull = weekdaysFull[selectedDay.date.getDay()];

  const eventTypeLabel = (type: string) => {
    const key = `calendar.eventTypes.${type}`;
    const label = t(key);
    return label === key ? type : label;
  };

  const goToMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setSelectedDate(next);
  };

  const goToToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedDate(today);
  };

  const selectDay = (day: CalendarDay) => {
    setSelectedDate(day.date);
    if (!day.isCurrentMonth) {
      setViewYear(day.date.getFullYear());
      setViewMonth(day.date.getMonth());
    }
  };

  const selectEventDay = (day: CalendarDay) => {
    selectDay(day);
    // The detail card sits above the events list; bring it into view on mobile.
    setTimeout(() => detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

  if (!hydrated) return <CalendarSkeleton />;

  return (
    <div className="h-full overflow-y-auto reader-scroll">
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto w-full max-w-4xl px-4 py-6 pb-10 sm:px-6 lg:max-w-5xl"
      >
        {/* ── Hero + month grid ─────────────────────────────── */}
        <Card className="gap-0 overflow-hidden border-0 py-0 shadow-sm">
          <div className="relative bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-800 px-4 py-4 text-white sm:px-5">
            <CalendarDays className="absolute -right-5 -top-5 h-28 w-28 opacity-10" />
            <div className="relative flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm">
                  <CalendarDays className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold leading-tight">{t('calendar.title')}</p>
                  <p className="text-[11px] text-emerald-50">{t('calendar.subtitle')}</p>
                </div>
              </div>
              <div className="text-start sm:text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-50">{t('calendar.today')}</p>
                <p className="text-sm font-semibold">{getHijriForDate(today, hijriOffset).formatted}</p>
                <p className="text-[10px] text-emerald-50">{formatGregorianFull(today, locale, months, weekdaysFull)}</p>
              </div>
            </div>
          </div>

          <div className="p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0 touch-target"
                onClick={() => goToMonth(-1)}
                aria-label={t('common.previous')}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0 text-center">
                <p className="truncate text-sm font-bold sm:text-base">{formatGregorianMonth(viewDate, locale, months)}</p>
                <p className="truncate text-[10px] font-medium text-primary sm:text-[11px]">{hijriSpan}</p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px] touch-target" onClick={goToToday}>
                  {t('calendar.today')}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 touch-target"
                  onClick={() => goToMonth(1)}
                  aria-label={t('common.next')}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Weekday headers: Sunday red, Friday green */}
            <div className="mb-1 grid grid-cols-7 gap-1">
              {WEEKDAY_KEYS.map((key, index) => (
                <div
                  key={key}
                  className={`rounded-md py-1.5 text-center text-[10px] font-semibold uppercase tracking-wide ${
                    index === 5
                      ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'
                      : index === 0
                        ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                        : 'text-muted-foreground'
                  }`}
                >
                  {t(key)}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day) => {
                const isSunday = day.date.getDay() === 0;
                const isSelected = isSameLocalDay(day.date, selectedDay.date);
                const eventNames = day.events.map((event) => event.name).join(', ');

                return (
                  <button
                    key={`${day.date.getFullYear()}-${day.date.getMonth()}-${day.dayOfMonth}`}
                    type="button"
                    onClick={() => selectDay(day)}
                    aria-pressed={isSelected}
                    aria-current={day.isToday ? 'date' : undefined}
                    aria-label={`${formatGregorianFull(day.date, locale, months, weekdaysFull)} — ${day.hijriDay} ${day.hijriMonthName} ${day.hijriYear} AH${eventNames ? ` — ${eventNames}` : ''}`}
                    className={`relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-xl border border-transparent pb-2.5 transition-colors sm:min-h-[62px] ${
                      !day.isCurrentMonth
                        ? 'hover:bg-muted/60'
                        : day.isFriday
                          ? 'bg-emerald-500/10 hover:bg-emerald-500/15'
                          : isSunday
                            ? 'bg-rose-500/10 hover:bg-rose-500/15'
                            : 'hover:bg-muted/60'
                    } ${
                      isSelected
                        ? 'ring-2 ring-foreground/45 ring-inset'
                        : day.isToday
                          ? 'border-foreground/25'
                          : ''
                    }`}
                  >
                    {day.isToday && (
                      <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-primary" />
                    )}
                    <span
                      className={`text-[13px] font-bold leading-none sm:text-sm ${
                        !day.isCurrentMonth
                          ? 'text-muted-foreground'
                          : day.isFriday
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : isSunday
                              ? 'text-rose-700 dark:text-rose-400'
                              : day.isToday
                                ? 'text-primary'
                                : 'text-foreground'
                      }`}
                    >
                      {day.dayOfMonth}
                    </span>
                    <span
                      className={`text-[10px] leading-none ${
                        !day.isCurrentMonth
                          ? 'text-muted-foreground'
                          : day.isFriday
                            ? 'text-emerald-800 dark:text-emerald-300'
                            : isSunday
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-muted-foreground'
                      }`}
                    >
                      {day.hijriDay}
                    </span>
                    {day.events.length > 0 && (
                      <span className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5">
                        {day.events.slice(0, 3).map((event, eventIndex) => (
                          <EventDot key={eventIndex} color={event.color} />
                        ))}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-border/50 pt-2.5 text-[10px] text-muted-foreground">
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-[4px] bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/30" />
                {t('calendar.jumuahShort')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-3 w-3 rounded-[4px] bg-rose-500/15 ring-1 ring-inset ring-rose-500/30" />
                {t('calendar.sunday')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-primary" />
                {t('calendar.today')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {t('calendar.eventTypes.eid')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {t('calendar.eventTypes.holy')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                {t('calendar.eventTypes.notable')}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-purple-500/60" />
                {t('calendar.eventTypes.fasting')}
              </span>
            </div>
          </div>
        </Card>

        {/* ── Selected day ──────────────────────────────────── */}
        <Card ref={detailRef} className="mt-4 scroll-mt-4 border-0 shadow-sm">
          <div className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {selectedDay.isToday ? t('calendar.today') : t('calendar.selectedDay')}
                </p>
                <p className="mt-0.5 text-lg font-bold leading-tight">{selectedHijri.formatted}</p>
                <p className="text-xs text-muted-foreground">{formatGregorianFull(selectedDay.date, locale, months, weekdaysFull)}</p>
              </div>
              <Badge variant="secondary" className="text-[10px]">{weekdayFull}</Badge>
            </div>

            {selectedHijri.monthNameAr && (
              <p dir="rtl" className="mt-2 font-arabic text-lg text-foreground/80">
                {selectedHijri.day} {selectedHijri.monthNameAr} {selectedHijri.year} هـ
              </p>
            )}

            {selectedDay.isFriday && (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/10 px-3 py-2 text-emerald-700 dark:text-emerald-300">
                <Moon className="h-4 w-4 shrink-0" />
                <p className="text-xs font-medium">{t('calendar.jumuah')}</p>
              </div>
            )}

            {selectedDay.events.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {selectedDay.events.map((event, index) => (
                  <div key={index} className="flex items-start gap-2.5 rounded-xl bg-muted/40 p-2.5">
                    <EventDot color={event.color} className="mt-1 h-2.5 w-2.5" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-semibold">{event.name}</p>
                        <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">
                          {eventTypeLabel(event.type)}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[10px] text-muted-foreground">{event.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Separator className="my-3" />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary" />
                <p className="text-xs font-semibold">{t('calendar.prayerTimes')}</p>
              </div>
              <p className="min-w-0 truncate text-[10px] text-muted-foreground">
                {t('calendar.locationLine', {
                  city: settings.locationName,
                  method: currentMethod?.shortName || settings.methodId.toUpperCase(),
                })}
              </p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {PRAYER_ROWS.map(({ key, nameKey, Icon }) => (
                <div
                  key={key}
                  className="flex items-center justify-between gap-2 rounded-lg bg-muted/40 px-2.5 py-1.5"
                >
                  <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                    <Icon className="h-3 w-3" />
                    {t(nameKey)}
                  </span>
                  <span className="text-[11px] font-semibold tabular-nums">
                    {formatPrayerTime(prayerTimes[key], settings.timeFormat24h)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </Card>

        {/* ── Events this month ─────────────────────────────── */}
        <Card className="mt-4 border-0 shadow-sm">
          <div className="p-4">
            <div className="mb-2.5 flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-500" />
              <p className="text-sm font-semibold">{t('calendar.eventsThisMonth')}</p>
              {monthEvents.length > 0 && (
                <Badge variant="secondary" className="ml-auto text-[10px]">{monthEvents.length}</Badge>
              )}
            </div>

            {monthEvents.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-muted-foreground">{t('calendar.noEvents')}</p>
            ) : (
              <div className="space-y-1">
                {monthEvents.map(({ day, event }, index) => (
                  <button
                    key={`${day.date.getFullYear()}-${day.date.getMonth()}-${day.dayOfMonth}-${index}`}
                    type="button"
                    onClick={() => selectEventDay(day)}
                    className="flex w-full items-start gap-2.5 rounded-xl p-2.5 text-start transition-colors hover:bg-muted/60"
                  >
                    <EventDot color={event.color} className="mt-1 h-2.5 w-2.5" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold">{event.name}</span>
                        <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">
                          {formatGregorianShort(day.date, locale, months)}
                        </Badge>
                      </span>
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">
                        {event.description}
                      </span>
                    </span>
                    <ChevronRight className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>
      </motion.div>
    </div>
  );
}
