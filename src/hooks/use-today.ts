'use client';

import { useEffect, useState } from 'react';
import { isSameLocalDay } from '@/lib/calendar';

/**
 * Current local date. Re-renders when the calendar day changes, so screens
 * that stay open overnight (home, calendar) do not keep yesterday's date.
 */
export function useToday(): Date {
  const [today, setToday] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setToday((previous) => (isSameLocalDay(previous, now) ? previous : now));
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  return today;
}
