'use client';

import { useMemo } from 'react';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { generateCalendarGrid, getHijriForDate } from '@/lib/hijri-date';
import { GREGORIAN_MONTH_KEYS, formatGregorianMonth } from '@/lib/calendar';
import { useToday } from '@/hooks/use-today';
import { useT, useLocaleInfo } from '@/lib/i18n';

const WEEKDAY_KEYS = [
  'home.weekDays.su', 'home.weekDays.mo', 'home.weekDays.tu',
  'home.weekDays.we', 'home.weekDays.th', 'home.weekDays.fr',
  'home.weekDays.sa',
] as const;

/** Compact current-month preview; the whole card opens the Calendar view. */
export function MiniCalendar({
  onOpen,
  hijriDayOffset = 0,
}: {
  onOpen: () => void;
  hijriDayOffset?: number;
}) {
  const t = useT();
  const locale = useLocaleInfo().code;
  const months = GREGORIAN_MONTH_KEYS.map((key) => t(`calendar.months.${key}`));
  const today = useToday();

  const days = useMemo(
    () => generateCalendarGrid(today.getFullYear(), today.getMonth(), {}, hijriDayOffset),
    [today, hijriDayOffset]
  );
  const hijri = useMemo(() => getHijriForDate(today, hijriDayOffset), [today, hijriDayOffset]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full text-start"
      aria-label={t('calendar.open')}
    >
      <Card className="gap-0 overflow-hidden border-0 py-0 shadow-sm transition-shadow hover:shadow-md">
        <div className="p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm">
                <CalendarDays className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{t('calendar.title')}</p>
                <p className="truncate text-[10px] text-muted-foreground">{hijri.formatted}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-[11px] font-medium text-muted-foreground">
                {formatGregorianMonth(today, locale, months)}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
            </div>
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {WEEKDAY_KEYS.map((key, index) => (
              <div
                key={key}
                className={`py-1 text-center text-[10px] font-semibold uppercase ${
                  index === 5
                    ? 'text-emerald-800 dark:text-emerald-400'
                    : index === 0
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-muted-foreground'
                }`}
              >
                {t(key)}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5">
            {days.map((day, index) => {
              const isSunday = day.date.getDay() === 0;
              return (
                <div
                  key={`${day.date.getFullYear()}-${day.date.getMonth()}-${index}`}
                  className={`relative mx-auto flex h-7 w-7 items-center justify-center rounded-md text-[10px] font-medium leading-none ${
                    !day.isCurrentMonth
                      ? 'font-normal text-muted-foreground'
                      : day.isToday
                        ? 'bg-primary font-bold text-primary-foreground'
                        : day.isFriday
                          ? 'bg-emerald-500/10 font-semibold text-emerald-700 dark:text-emerald-300'
                          : isSunday
                            ? 'bg-rose-500/10 text-rose-700 dark:text-rose-400'
                            : 'text-foreground/80'
                  }`}
                >
                  {day.dayOfMonth}
                  {day.isCurrentMonth && day.events.length > 0 && !day.isToday && (
                    <span className="absolute bottom-0 left-1/2 h-0.5 w-0.5 -translate-x-1/2 rounded-full bg-amber-500" />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Card>
    </button>
  );
}
