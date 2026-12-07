'use client';

import { useEffect, useState } from 'react';
import { BookOpen, Loader2, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const ARABIC_WIDTHS = [
  'max-w-[92%]',
  'max-w-[86%]',
  'max-w-[90%]',
  'max-w-[84%]',
  'max-w-[88%]',
  'max-w-[82%]',
];

const TRANSLATION_WIDTHS = [
  'w-[76%]',
  'w-[64%]',
  'w-[70%]',
  'w-[58%]',
  'w-[72%]',
  'w-[62%]',
];

/**
 * Hold a loading UI back briefly so fast, cache-warm surahs never flash a
 * skeleton. The state reset runs in a timer so no setState happens
 * synchronously inside the effect.
 */
export function useDelayedVisible(active: boolean, delayMs = 150): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!active) {
      const reset = setTimeout(() => setVisible(false), 0);
      return () => clearTimeout(reset);
    }
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [active, delayMs]);

  return active && visible;
}

/**
 * Neutral, ayah-shaped placeholder. Deliberately avoids the shared gold
 * `bg-accent` skeleton and does not render a second bismillah or ornament —
 * the real bismillah stays visible above it.
 */
export function SurahSkeleton() {
  const t = useT();
  const label = t('quran.loadingSurah');

  return (
    <div role="status" aria-live="polite" aria-label={label} className="space-y-6 py-2">
      {ARABIC_WIDTHS.map((width, index) => (
        <div key={width} className="space-y-2.5">
          <Skeleton
            className={cn('mx-auto h-7 w-full bg-muted-foreground/15', width)}
          />
          <Skeleton
            className={cn('h-3.5 bg-muted-foreground/10', TRANSLATION_WIDTHS[index])}
          />
          {index < ARABIC_WIDTHS.length - 1 && <Separator className="my-2 opacity-40" />}
        </div>
      ))}
    </div>
  );
}

export function SurahLoadError({
  onRetry,
  isRetrying = false,
}: {
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  const t = useT();

  return (
    <div role="alert" className="text-center py-16 text-muted-foreground">
      <BookOpen className="mx-auto mb-3 h-12 w-12 opacity-30" aria-hidden="true" />
      <p className="mb-1 text-sm">{t('quran.surahLoadFailed')}</p>
      <p className="mb-3 text-xs text-muted-foreground/60">{t('quran.surahLoadFailedDesc')}</p>
      <Button variant="outline" size="sm" onClick={onRetry} disabled={isRetrying}>
        {isRetrying ? (
          <Loader2 className="me-1.5 h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <RotateCcw className="me-1.5 h-3.5 w-3.5" aria-hidden="true" />
        )}
        {t('common.retry')}
      </Button>
    </div>
  );
}

export function SurahRefreshNotice({
  onRetry,
  isRetrying = false,
}: {
  onRetry: () => void;
  isRetrying?: boolean;
}) {
  const t = useT();

  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
    >
      <span>{t('quran.refreshFailedNotice')}</span>
      <Button
        variant="ghost"
        size="sm"
        className="h-8 px-2 text-xs"
        onClick={onRetry}
        disabled={isRetrying}
      >
        {isRetrying && <Loader2 className="me-1 h-3 w-3 animate-spin" aria-hidden="true" />}
        {t('common.retry')}
      </Button>
    </div>
  );
}
