'use client';

import { useState, useEffect, useCallback } from 'react';
import { ISLAMIC_EVENTS, getEventColor } from '@/lib/hijri-date';
import type { IslamicEvent } from '@/lib/hijri-date';

interface UseIslamicEventsResult {
  events: IslamicEvent[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useIslamicEvents(): UseIslamicEventsResult {
  const [events, setEvents] = useState<IslamicEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchEvents = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/islamic-events', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      if (data.events && data.events.length > 0) {
        setEvents(data.events);
      } else {
        // Build from static fallback
        const staticEvents = Object.entries(ISLAMIC_EVENTS).map(([key, def]) => {
          const [monthStr, dayStr] = key.split('-');
          return {
            id: `event-${key}`,
            hijriMonth: parseInt(monthStr, 10),
            hijriDay: parseInt(dayStr, 10),
            name: def.name,
            nameAr: def.nameAr ?? null,
            type: def.type,
            color: getEventColor(def.type),
            description: def.description,
          };
        });
        setEvents(staticEvents);
      }
      setError(null);
    } catch (err) {
      setError('Using fallback events');
      const staticEvents = Object.entries(ISLAMIC_EVENTS).map(([key, def]) => {
        const [monthStr, dayStr] = key.split('-');
        return {
          id: `event-${key}`,
          hijriMonth: parseInt(monthStr, 10),
          hijriDay: parseInt(dayStr, 10),
          name: def.name,
          nameAr: def.nameAr ?? null,
          type: def.type,
          color: getEventColor(def.type),
          description: def.description,
        };
      });
      setEvents(staticEvents);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [fetchEvents]);

  return { events, loading, error, refetch: fetchEvents };
}