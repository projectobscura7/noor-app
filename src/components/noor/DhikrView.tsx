'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Headphones,
  Loader2,
  Pause,
  Play,
  Search,
  Video,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useDhikrLibrary } from '@/hooks/use-dhikr-library';
import {
  DHIKR_LANGUAGES,
  DHIKR_LANGUAGE_LABEL_KEYS,
  DHIKR_TYPE_LABEL_KEYS,
  DHIKR_TYPES,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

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

export default function DhikrView() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState<DhikrLanguage | 'all'>('all');
  const [activeTab, setActiveTab] = useState<DhikrType>('audio');
  const [playingItem, setPlayingItem] = useState<DhikrLibraryItem | null>(null);
  const [videoItem, setVideoItem] = useState<DhikrLibraryItem | null>(null);
  const [readItem, setReadItem] = useState<DhikrLibraryItem | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const effectiveQuery = search.trim().length >= 2 ? search : '';
  const { data, isLoading, isError, error, refetch, isFetching } = useDhikrLibrary(
    effectiveQuery,
    language
  );

  const groups = useMemo(
    () => ({
      audio: data?.audio ?? [],
      video: data?.video ?? [],
      text: data?.text ?? [],
    }),
    [data]
  );
  const searching = search.trim().length >= 2;

  useEffect(
    () => () => {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
      }
      const video = videoRef.current;
      if (video) {
        video.pause();
        video.src = '';
      }
    },
    []
  );

  const pauseAudio = useCallback(() => {
    audioRef.current?.pause();
    setPlayingItem(null);
  }, []);

  const toggleAudio = useCallback(
    (item: DhikrLibraryItem) => {
      if (!item.mediaUrl) return;
      const audio = audioRef.current;
      if (!audio) return;

      if (playingItem?.id === item.id) {
        audio.pause();
        setPlayingItem(null);
        return;
      }

      audio.pause();
      audio.src = item.mediaUrl;
      audio.currentTime = 0;
      void audio
        .play()
        .then(() => setPlayingItem(item))
        .catch(() => {
          setPlayingItem(null);
          toast.error(t('dhikr.audioError'));
        });
    },
    [playingItem, t]
  );

  const openVideo = useCallback(
    (item: DhikrLibraryItem) => {
      pauseAudio();
      setVideoItem(item);
    },
    [pauseAudio]
  );

  const closeVideo = () => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
    setVideoItem(null);
  };

  const renderCard = (item: DhikrLibraryItem) => {
    const Icon = TYPE_ICONS[item.type];
    const playing = playingItem?.id === item.id;

    return (
      <article
        key={item.id}
        className="flex h-full flex-col rounded-2xl bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
      >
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
              </div>
            </div>
          </div>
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
              className="h-8"
              disabled={!item.mediaUrl}
              onClick={() => toggleAudio(item)}
              aria-pressed={playing}
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span className="ms-1.5">{playing ? t('dhikr.pause') : t('dhikr.listen')}</span>
            </Button>
          )}
          {item.type === 'video' && (
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              disabled={!item.mediaUrl}
              onClick={() => openVideo(item)}
            >
              <Video className="h-3.5 w-3.5" />
              <span className="ms-1.5">{t('dhikr.watch')}</span>
            </Button>
          )}
          {item.type === 'text' && (
            <Button size="sm" variant="outline" className="h-8" onClick={() => setReadItem(item)}>
              <BookOpen className="h-3.5 w-3.5" />
              <span className="ms-1.5">{t('common.read')}</span>
            </Button>
          )}
          {item.source && (
            <span className="truncate text-[10px] text-muted-foreground">{item.source}</span>
          )}
        </div>
      </article>
    );
  };

  const renderGroup = (type: DhikrType) => {
    const items = groups[type];
    if (items.length === 0) {
      const emptyKey =
        type === 'audio'
          ? 'dhikr.emptyAudio'
          : type === 'video'
            ? 'dhikr.emptyVideo'
            : 'dhikr.emptyText';
      return (
        <div className="rounded-2xl border border-dashed border-border/70 bg-card/40 px-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">{t(emptyKey)}</p>
        </div>
      );
    }
    return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{items.map(renderCard)}</div>;
  };

  if (isLoading && !data) {
    return (
      <div className="flex h-full flex-col">
        <div className="reader-scroll flex-1 overflow-y-auto">
          <div className="mx-auto max-w-4xl space-y-4 px-4 py-6 sm:px-6">
            <Skeleton className="h-9 w-40 rounded-xl" />
            <Skeleton className="h-10 w-full rounded-xl" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col" data-playing={playingItem?.id ?? 'none'}>
      <div className="reader-scroll flex-1 overflow-y-auto">
        <div className="px-4 pb-10 sm:px-6">
          <div className="mx-auto max-w-4xl lg:max-w-5xl">
            <header className="pb-5 pt-6">
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t('dhikr.title')}
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">{t('dhikr.subtitle')}</p>
            </header>

            <div className="relative mb-3">
              <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <label htmlFor="dhikr-search" className="sr-only">
                {t('common.search')}
              </label>
              <Input
                id="dhikr-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('dhikr.searchPlaceholder')}
                className="h-11 ps-9 pe-9"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute end-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-muted-foreground hover:text-foreground"
                  aria-label={t('common.close')}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              {isFetching && effectiveQuery && (
                <Loader2 className="absolute end-9 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
              )}
            </div>

            <div className="mb-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar" role="group" aria-label={t('dhikr.languageFilter')}>
              <Button
                type="button"
                size="sm"
                variant={language === 'all' ? 'default' : 'outline'}
                className="h-7 shrink-0 rounded-full px-3 text-[11px]"
                aria-pressed={language === 'all'}
                onClick={() => setLanguage('all')}
              >
                {t('dhikr.allLanguages')}
              </Button>
              {DHIKR_LANGUAGES.map((code) => (
                <Button
                  key={code}
                  type="button"
                  size="sm"
                  variant={language === code ? 'default' : 'outline'}
                  className="h-7 shrink-0 rounded-full px-3 text-[11px]"
                  aria-pressed={language === code}
                  onClick={() => setLanguage(code)}
                >
                  {languageLabel(t, code)}
                </Button>
              ))}
            </div>

            {data?.source === 'fallback' && (
              <div className="mb-4 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                {t('dhikr.fallbackNotice')}
              </div>
            )}

            {playingItem && (
              <div className="mb-4 flex items-center gap-3 rounded-2xl bg-card p-3 shadow-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-amber-200">
                  <Headphones className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {t('dhikr.nowPlaying')}
                  </p>
                  <p className="truncate text-sm font-semibold text-foreground">{playingItem.title}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => pauseAudio()}
                  aria-label={t('dhikr.pause')}
                >
                  <Pause className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}

            {isError && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error instanceof Error ? error.message : t('dhikr.loadError')}
                </span>
                <Button size="sm" variant="outline" onClick={() => void refetch()}>
                  {t('common.retry')}
                </Button>
              </div>
            )}

            {searching ? (
              <section className="space-y-6">
                <h2 className="text-sm font-semibold text-foreground">
                  {t('dhikr.searchResults')}
                </h2>
                {DHIKR_TYPES.every((type) => groups[type].length === 0) ? (
                  <div className="rounded-2xl border border-dashed border-border/70 px-4 py-10 text-center text-sm text-muted-foreground">
                    {t('common.noResults')}
                  </div>
                ) : (
                  DHIKR_TYPES.map((type) =>
                    groups[type].length > 0 ? (
                      <div key={type}>
                        <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {typeLabel(t, type)}
                          <Badge variant="secondary" className="text-[9px]">
                            {groups[type].length}
                          </Badge>
                        </h3>
                        {renderGroup(type)}
                      </div>
                    ) : null
                  )
                )}
              </section>
            ) : (
              <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as DhikrType)}>
                <TabsList className="grid h-10 w-full grid-cols-3">
                  {DHIKR_TYPES.map((type) => {
                    const Icon = TYPE_ICONS[type];
                    return (
                      <TabsTrigger key={type} value={type} className="gap-1.5">
                        <Icon className="h-3.5 w-3.5" />
                        {typeLabel(t, type)}
                        <span className="text-[10px] text-muted-foreground">
                          {groups[type].length}
                        </span>
                      </TabsTrigger>
                    );
                  })}
                </TabsList>
                {DHIKR_TYPES.map((type) => (
                  <TabsContent key={type} value={type} className="mt-3">
                    {renderGroup(type)}
                  </TabsContent>
                ))}
              </Tabs>
            )}
          </div>
        </div>
      </div>

      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingItem(null)}
        onError={() => {
          setPlayingItem(null);
          toast.error(t('dhikr.audioError'));
        }}
        className="hidden"
      />

      <Dialog open={Boolean(videoItem)} onOpenChange={(open) => !open && closeVideo()}>
        <DialogContent className="max-w-3xl overflow-hidden p-0">
          {videoItem && (
            <>
              <DialogHeader className="px-5 pb-2 pt-5">
                <DialogTitle>{videoItem.title}</DialogTitle>
                <DialogDescription>
                  {languageLabel(t, videoItem.language)}
                  {videoItem.source ? ` · ${videoItem.source}` : ''}
                </DialogDescription>
              </DialogHeader>
              <video
                ref={videoRef}
                src={videoItem.mediaUrl ?? undefined}
                controls
                autoPlay
                playsInline
                className="max-h-[70vh] w-full bg-black"
                onError={() => toast.error(t('dhikr.videoError'))}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(readItem)} onOpenChange={(open) => !open && setReadItem(null)}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          {readItem && (
            <>
              <DialogHeader>
                <DialogTitle>{readItem.title}</DialogTitle>
                <DialogDescription>
                  {languageLabel(t, readItem.language)}
                  {readItem.source ? ` · ${readItem.source}` : ''}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                {readItem.arabic && (
                  <p
                    className="font-arabic text-2xl leading-loose text-foreground"
                    lang="ar"
                    dir="rtl"
                  >
                    {readItem.arabic}
                  </p>
                )}
                {readItem.transliteration && (
                  <p className="text-sm font-medium text-muted-foreground">
                    {readItem.transliteration}
                  </p>
                )}
                {readItem.translation && (
                  <p className="text-sm leading-relaxed text-foreground">{readItem.translation}</p>
                )}
                {readItem.body && (
                  <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                    {readItem.body}
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
