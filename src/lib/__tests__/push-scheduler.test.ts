import { describe, expect, it, vi } from 'vitest';

const prayerTimes = vi.hoisted(() => ({
  fajr24: 5 * 3600,
  sunrise24: 6 * 3600,
  dhuhr24: 12 * 3600,
  asr24: 15 * 3600,
  maghrib24: 18 * 3600,
  isha24: 20 * 3600,
}));

vi.mock('@/lib/prayer-times', () => ({
  getPrayerTimes24: () => prayerTimes,
}));

import { isQuietHour, planPushReminders, type PushReminderPrefs } from '@/lib/push-scheduler';

const PREFS: PushReminderPrefs = {
  timezone: 'UTC',
  latitude: 41.7,
  longitude: 44.8,
  methodId: 'mwl',
  asrMethod: "Shafi'i",
  quietStart: 0,
  quietEnd: 0,
  reminders: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
  planReminderEnabled: false,
  planReminderHour: 20,
};

function utc(hour: number, minute = 0): Date {
  return new Date(Date.UTC(2026, 11, 9, hour, minute, 0));
}

const EMPTY_STATE = { lastSentDate: null, sentToday: [] };

describe('planPushReminders', () => {
  it('sends a prayer inside its window', () => {
    const plan = planPushReminders(PREFS, utc(5, 0), EMPTY_STATE);
    expect(plan).toMatchObject({ dateKey: '2026-12-09', send: ['fajr'], quiet: [] });
  });

  it('accepts the whole reminder window and rejects just outside it', () => {
    expect(planPushReminders(PREFS, utc(5, 9), EMPTY_STATE).send).toEqual(['fajr']);
    expect(planPushReminders(PREFS, utc(5, 10), EMPTY_STATE).send).toEqual([]);
    expect(planPushReminders(PREFS, utc(4, 59), EMPTY_STATE).send).toEqual([]);
  });

  it('does not re-send a prayer already handled today', () => {
    const plan = planPushReminders(PREFS, utc(12, 2), {
      lastSentDate: '2026-12-09',
      sentToday: ['fajr', 'dhuhr'],
    });
    expect(plan.send).toEqual([]);
  });

  it('treats a previous day as a fresh slate', () => {
    const plan = planPushReminders(PREFS, utc(5, 1), {
      lastSentDate: '2026-12-08',
      sentToday: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
    });
    expect(plan.send).toEqual(['fajr']);
    expect(plan.dateKey).toBe('2026-12-09');
  });

  it('suppresses due prayers during quiet hours and marks them handled', () => {
    const quietPlan = planPushReminders(
      { ...PREFS, quietStart: 22, quietEnd: 6 },
      utc(5, 0),
      { lastSentDate: '2026-12-09', sentToday: [] }
    );
    expect(quietPlan).toMatchObject({ send: [], quiet: ['fajr'] });
  });

  it('does not quiet hours when start equals end', () => {
    const plan = planPushReminders(
      { ...PREFS, quietStart: 5, quietEnd: 5 },
      utc(5, 0),
      EMPTY_STATE
    );
    expect(plan.send).toEqual(['fajr']);
  });

  it('respects the enabled prayer subset', () => {
    const plan = planPushReminders(
      { ...PREFS, reminders: ['dhuhr'] },
      utc(5, 0),
      EMPTY_STATE
    );
    expect(plan.send).toEqual([]);
    expect(planPushReminders({ ...PREFS, reminders: ['dhuhr'] }, utc(12, 0), EMPTY_STATE).send).toEqual([
      'dhuhr',
    ]);
  });

  it('returns no plan for an invalid timezone', () => {
    const plan = planPushReminders(
      { ...PREFS, timezone: 'Not/AZone' },
      utc(5, 0),
      EMPTY_STATE
    );
    expect(plan).toEqual({
      dateKey: null,
      send: [],
      quiet: [],
      sendPlan: false,
      quietPlan: false,
      previousDateKey: null,
      lateSend: [],
      lateQuiet: [],
    });
  });

  it('honours the subscription timezone wall clock', () => {
    // 05:00 UTC is 09:00 in Asia/Dubai (UTC+4); Fajr at 05:00 local is long
    // past, Dhuhr at 12:00 is not due yet.
    const plan = planPushReminders(
      { ...PREFS, timezone: 'Asia/Dubai' },
      utc(5, 0),
      EMPTY_STATE
    );
    expect(plan.dateKey).toBe('2026-12-09');
    expect(plan.send).toEqual([]);
  });

  it('schedules the daily reading-plan reminder inside its window', () => {
    const enabled = { ...PREFS, planReminderEnabled: true, planReminderHour: 20 };
    expect(planPushReminders(enabled, utc(20, 0), EMPTY_STATE).sendPlan).toBe(true);
    expect(planPushReminders(enabled, utc(20, 9), EMPTY_STATE).sendPlan).toBe(true);
    expect(planPushReminders(enabled, utc(20, 10), EMPTY_STATE).sendPlan).toBe(false);
    expect(planPushReminders(enabled, utc(19, 59), EMPTY_STATE).sendPlan).toBe(false);
  });

  it('does not repeat the plan reminder once handled today', () => {
    const enabled = { ...PREFS, planReminderEnabled: true, planReminderHour: 20 };
    const plan = planPushReminders(enabled, utc(20, 1), {
      lastSentDate: '2026-12-09',
      sentToday: ['plan'],
    });
    expect(plan.sendPlan).toBe(false);
    expect(plan.quietPlan).toBe(false);
  });

  it('uses seconds precision so a reminder is never sent early', () => {
    const original = prayerTimes.fajr24;
    try {
      prayerTimes.fajr24 = 5 * 3600 + 30;
      expect(planPushReminders(PREFS, utc(5, 0), EMPTY_STATE).send).toEqual([]);
      const atThirty = new Date(Date.UTC(2026, 11, 9, 5, 0, 30));
      expect(planPushReminders(PREFS, atThirty, EMPTY_STATE).send).toEqual(['fajr']);
    } finally {
      prayerTimes.fajr24 = original;
    }
  });

  it('suppresses the plan reminder during quiet hours', () => {
    const plan = planPushReminders(
      { ...PREFS, planReminderEnabled: true, planReminderHour: 20, quietStart: 19, quietEnd: 21 },
      utc(20, 0),
      EMPTY_STATE
    );
    expect(plan.sendPlan).toBe(false);
    expect(plan.quietPlan).toBe(true);
  });

  describe('midnight crossing', () => {
    const at = (hour: number, minute: number, second = 0) =>
      new Date(Date.UTC(2026, 11, 10, hour, minute, second));

    it('reports a prayer whose window crossed midnight under the previous date', () => {
      const original = prayerTimes.isha24;
      try {
        prayerTimes.isha24 = 23 * 3600 + 55 * 60; // 23:55
        const plan = planPushReminders(PREFS, at(0, 3), EMPTY_STATE);

        expect(plan.dateKey).toBe('2026-12-10');
        expect(plan.send).toEqual([]);
        expect(plan.previousDateKey).toBe('2026-12-09');
        expect(plan.lateSend).toEqual(['isha']);

        // Last second inside the window, and just outside it.
        expect(planPushReminders(PREFS, at(0, 4, 59), EMPTY_STATE).lateSend).toEqual(['isha']);
        expect(planPushReminders(PREFS, at(0, 5), EMPTY_STATE).lateSend).toEqual([]);
      } finally {
        prayerTimes.isha24 = original;
      }
    });

    it('does not report a prayer whose window ended before midnight', () => {
      const original = prayerTimes.isha24;
      try {
        prayerTimes.isha24 = 23 * 3600 + 45 * 60; // window ends 23:55
        const plan = planPushReminders(PREFS, at(0, 3), EMPTY_STATE);
        expect(plan.lateSend).toEqual([]);
      } finally {
        prayerTimes.isha24 = original;
      }
    });

    it('skips a late prayer already handled for the previous day', () => {
      const original = prayerTimes.isha24;
      try {
        prayerTimes.isha24 = 23 * 3600 + 55 * 60;
        const plan = planPushReminders(PREFS, at(0, 3), {
          lastSentDate: '2026-12-09',
          sentToday: ['isha'],
        });
        expect(plan.previousDateKey).toBe('2026-12-09');
        expect(plan.lateSend).toEqual([]);
      } finally {
        prayerTimes.isha24 = original;
      }
    });

    it('routes a late prayer through quiet hours', () => {
      const original = prayerTimes.isha24;
      try {
        prayerTimes.isha24 = 23 * 3600 + 55 * 60;
        const plan = planPushReminders(
          { ...PREFS, quietStart: 22, quietEnd: 6 },
          at(0, 3),
          EMPTY_STATE
        );
        expect(plan.lateSend).toEqual([]);
        expect(plan.lateQuiet).toEqual(['isha']);
      } finally {
        prayerTimes.isha24 = original;
      }
    });

    it('rolls the previous date back across a month boundary', () => {
      const plan = planPushReminders(PREFS, new Date(Date.UTC(2027, 0, 1, 0, 3)), EMPTY_STATE);
      expect(plan.dateKey).toBe('2027-01-01');
      expect(plan.previousDateKey).toBe('2026-12-31');
    });
  });
});

describe('isQuietHour', () => {
  it('handles same-day and wrapped windows', () => {
    expect(isQuietHour(13, 12, 14)).toBe(true);
    expect(isQuietHour(15, 12, 14)).toBe(false);
    expect(isQuietHour(23, 22, 6)).toBe(true);
    expect(isQuietHour(5, 22, 6)).toBe(true);
    expect(isQuietHour(6, 22, 6)).toBe(false);
    expect(isQuietHour(12, 22, 6)).toBe(false);
    expect(isQuietHour(12, 12, 12)).toBe(false);
  });
});
