'use client';

import { useState } from 'react';
import {
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Timer,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  DHIKR_PLAYBACK_RATES,
  DHIKR_SLEEP_TIMER_MINUTES,
  type DhikrRepeatMode,
} from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import type { DhikrPlaybackSettings } from '@/stores/useDhikrStore';
import { formatPlaybackTime } from '@/lib/dhikr-playback';
import { useT } from '@/lib/i18n';

export interface DhikrPlayerProps {
  current: DhikrLibraryItem;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  settings: DhikrPlaybackSettings;
  sleepRemainingSec: number | null;
  sleepAtTrackEnd: boolean;
  isFavorite: boolean;
  onToggle: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onStartOver: () => void;
  onSeek: (seconds: number) => void;
  onRateChange: (rate: number) => void;
  onRepeatChange: (mode: DhikrRepeatMode) => void;
  onAutoplayChange: (autoplay: boolean) => void;
  onSleepTimer: (minutes: number | 'end' | null) => void;
  onToggleFavorite: () => void;
}

export function DhikrPlayer({
  current,
  isPlaying,
  currentTime,
  duration,
  settings,
  sleepRemainingSec,
  sleepAtTrackEnd,
  isFavorite,
  onToggle,
  onPrevious,
  onNext,
  onStartOver,
  onSeek,
  onRateChange,
  onRepeatChange,
  onAutoplayChange,
  onSleepTimer,
  onToggleFavorite,
}: DhikrPlayerProps) {
  const t = useT();
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const max = Math.max(duration, 1);
  const shownTime = seekPreview ?? currentTime;

  const repeatLabel =
    settings.repeatMode === 'one'
      ? t('dhikr.repeatOne')
      : settings.repeatMode === 'all'
        ? t('dhikr.repeatAll')
        : t('dhikr.repeatOff');

  return (
    <div className="mb-4 rounded-2xl bg-card p-3 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-amber-200">
          <Play className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
            {t('dhikr.nowPlaying')}
          </p>
          <p className="truncate text-sm font-semibold text-foreground">{current.title}</p>
        </div>
        <Button
          size="icon"
          variant="ghost"
          aria-label={isFavorite ? t('dhikr.removeFavorite') : t('dhikr.addFavorite')}
          aria-pressed={isFavorite}
          onClick={onToggleFavorite}
        >
          <Heart className={isFavorite ? 'h-4 w-4 fill-current text-rose-500' : 'h-4 w-4'} />
        </Button>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <span className="w-10 shrink-0 text-end text-[10px] tabular-nums text-muted-foreground">
          {formatPlaybackTime(shownTime)}
        </span>
        <Slider
          aria-label={t('dhikr.seek')}
          value={[Math.min(shownTime, max)]}
          max={max}
          step={1}
          className="flex-1"
          onValueChange={(value) => setSeekPreview(value[0] ?? 0)}
          onValueCommit={(value) => {
            setSeekPreview(null);
            onSeek(value[0] ?? 0);
          }}
        />
        <span className="w-10 shrink-0 text-[10px] tabular-nums text-muted-foreground">
          {formatPlaybackTime(duration)}
        </span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label={t('common.previous')}
          onClick={onPrevious}
        >
          <SkipBack className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="outline"
          className="h-9 w-9"
          aria-label={isPlaying ? t('dhikr.pause') : t('dhikr.listen')}
          onClick={onToggle}
        >
          {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label={t('common.next')}
          onClick={onNext}
        >
          <SkipForward className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          aria-label={t('dhikr.startOver')}
          onClick={onStartOver}
        >
          <RotateCcw className="h-4 w-4" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 px-2 text-[11px]"
              aria-label={t('dhikr.repeat')}
            >
              {settings.repeatMode === 'one' ? (
                <Repeat1 className="h-3.5 w-3.5" />
              ) : (
                <Repeat className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{repeatLabel}</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuRadioGroup
              value={settings.repeatMode}
              onValueChange={(value) => onRepeatChange(value as DhikrRepeatMode)}
            >
              <DropdownMenuRadioItem value="off">
                {t('dhikr.repeatOff')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="one">
                {t('dhikr.repeatOne')}
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="all">
                {t('dhikr.repeatAll')}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <Select
          value={String(settings.rate)}
          onValueChange={(value) => onRateChange(Number(value))}
        >
          <SelectTrigger
            className="h-8 w-[74px] text-[11px]"
            aria-label={t('dhikr.playbackSpeed')}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DHIKR_PLAYBACK_RATES.map((rate) => (
              <SelectItem key={rate} value={String(rate)}>
                {rate}×
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              size="sm"
              variant="ghost"
              className="h-8 gap-1.5 px-2 text-[11px]"
              aria-label={t('dhikr.sleepTimer')}
            >
              <Timer className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {sleepAtTrackEnd
                  ? t('dhikr.sleepEndOfTrack')
                  : sleepRemainingSec !== null
                    ? t('dhikr.sleepRemaining', {
                        minutes: Math.max(1, Math.ceil(sleepRemainingSec / 60)),
                      })
                    : t('dhikr.sleepTimer')}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-44 p-2">
            <div className="flex flex-col">
              <Button
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => onSleepTimer(null)}
              >
                {t('dhikr.sleepOff')}
              </Button>
              {DHIKR_SLEEP_TIMER_MINUTES.map((minutes) => (
                <Button
                  key={minutes}
                  variant="ghost"
                  size="sm"
                  className="justify-start"
                  onClick={() => onSleepTimer(minutes)}
                >
                  {t('dhikr.sleepMinutes', { minutes })}
                </Button>
              ))}
              <Button
                variant="ghost"
                size="sm"
                className="justify-start"
                onClick={() => onSleepTimer('end')}
              >
                {t('dhikr.sleepEndOfTrack')}
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        <div className="ms-auto flex items-center gap-1.5">
          <Switch
            id="dhikr-autoplay"
            checked={settings.autoplayNext}
            onCheckedChange={onAutoplayChange}
          />
          <Label htmlFor="dhikr-autoplay" className="text-[10px] text-muted-foreground">
            {t('dhikr.autoplayNext')}
          </Label>
        </div>
      </div>
    </div>
  );
}
