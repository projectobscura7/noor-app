'use client';

import {
  BookOpen,
  Headphones,
  Heart,
  Pause,
  Play,
  Star,
  Video,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DhikrDownloadButton } from '@/components/noor/dhikr-download-button';
import {
  DHIKR_LANGUAGE_LABEL_KEYS,
  DHIKR_TYPE_LABEL_KEYS,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import type { DhikrProgressEntry } from '@/stores/useDhikrStore';
import { formatPlaybackTime } from '@/lib/dhikr-playback';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

const TYPE_ICONS: Record<DhikrType, typeof Headphones> = {
  audio: Headphones,
  video: Video,
  text: BookOpen,
};

function typeLabel(t: ReturnType<typeof useT>, type: DhikrType): string {
  return t(DHIKR_TYPE_LABEL_KEYS[type]);
}

function languageLabel(t: ReturnType<typeof useT>, language: DhikrLanguage): string {
  return t(DHIKR_LANGUAGE_LABEL_KEYS[language]);
}

function itemSummary(item: DhikrLibraryItem): string {
  return item.description || item.translation || item.body || '';
}

export interface DhikrCardProps {
  item: DhikrLibraryItem;
  isPlaying: boolean;
  isFavorite: boolean;
  savedProgress?: DhikrProgressEntry;
  onListen: (item: DhikrLibraryItem) => void;
  onWatch: (item: DhikrLibraryItem) => void;
  onRead: (item: DhikrLibraryItem) => void;
  onToggleFavorite: (item: DhikrLibraryItem) => void;
}

export function DhikrCard({
  item,
  isPlaying,
  isFavorite,
  savedProgress,
  onListen,
  onWatch,
  onRead,
  onToggleFavorite,
}: DhikrCardProps) {
  const t = useT();
  const Icon = TYPE_ICONS[item.type];

  return (
    <article className="flex h-full flex-col rounded-2xl bg-card p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-amber-200 shadow-sm">
            <Icon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-foreground">{item.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <Badge variant="secondary" className="text-[9px] font-medium">
                {languageLabel(t, item.language)}
              </Badge>
              <Badge variant="outline" className="text-[9px] font-medium">
                {typeLabel(t, item.type)}
              </Badge>
              {item.featured && (
                <Badge variant="outline" className="gap-1 text-[9px] font-medium">
                  <Star className="h-2.5 w-2.5 fill-current" />
                  {t('dhikr.featured')}
                </Badge>
              )}
              {item.collections.slice(0, 1).map((collection) => (
                <Badge
                  key={collection.id}
                  variant="outline"
                  className="max-w-[130px] truncate text-[9px] font-medium"
                >
                  {collection.name}
                </Badge>
              ))}
              {item.collections.length > 1 && (
                <span className="text-[9px] text-muted-foreground">
                  +{item.collections.length - 1}
                </span>
              )}
            </div>
          </div>
        </div>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0 touch-target"
          aria-label={isFavorite ? t('dhikr.removeFavorite') : t('dhikr.addFavorite')}
          aria-pressed={isFavorite}
          onClick={() => onToggleFavorite(item)}
        >
          <Heart className={isFavorite ? 'h-4 w-4 fill-current text-rose-500' : 'h-4 w-4'} />
        </Button>
      </div>

      {item.arabic && (
        <p
          className={cn(
            'font-arabic mt-3 text-lg leading-relaxed text-foreground',
            item.arabic.length > 44 && 'text-base'
          )}
          lang="ar"
          dir="rtl"
        >
          {item.arabic}
        </p>
      )}

      {itemSummary(item) && (
        <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{itemSummary(item)}</p>
      )}

      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        {item.type === 'audio' && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 touch-target"
            disabled={!item.mediaUrl}
            onClick={() => onListen(item)}
            aria-pressed={isPlaying}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="ms-1.5">{isPlaying ? t('dhikr.pause') : t('dhikr.listen')}</span>
          </Button>
        )}
        {item.type === 'video' && (
          <Button
            size="sm"
            variant="outline"
            className="h-8 touch-target"
            disabled={!item.mediaUrl}
            onClick={() => onWatch(item)}
          >
            <Video className="h-3.5 w-3.5" />
            <span className="ms-1.5">{t('dhikr.watch')}</span>
          </Button>
        )}
        {item.type === 'text' && (
          <Button size="sm" variant="outline" className="h-8 touch-target" onClick={() => onRead(item)}>
            <BookOpen className="h-3.5 w-3.5" />
            <span className="ms-1.5">{t('common.read')}</span>
          </Button>
        )}
        {item.type !== 'text' && (
          <DhikrDownloadButton url={item.mediaUrl} title={item.title} />
        )}
        {savedProgress && savedProgress.positionSec > 0 && (
          <span className="text-[10px] text-muted-foreground">
            {t('dhikr.resume')} {formatPlaybackTime(savedProgress.positionSec)}
          </span>
        )}
        {item.source && (
          <span className="truncate text-[10px] text-muted-foreground">{item.source}</span>
        )}
      </div>
    </article>
  );
}
