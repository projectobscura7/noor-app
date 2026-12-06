'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  BookOpen,
  Heart,
  Headphones,
  Loader2,
  Search,
  Star,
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
import { DhikrCard } from '@/components/noor/dhikr-card';
import { DhikrPlayer } from '@/components/noor/dhikr-player';
import { useDhikrLibrary } from '@/hooks/use-dhikr-library';
import { useDhikrPlayer } from '@/hooks/use-dhikr-player';
import { useDhikrUserSync } from '@/hooks/use-dhikr-user-sync';
import {
  DHIKR_LANGUAGES,
  DHIKR_LANGUAGE_LABEL_KEYS,
  DHIKR_RESUME_END_MARGIN_SECONDS,
  DHIKR_RESUME_MIN_SECONDS,
  DHIKR_TYPE_LABEL_KEYS,
  DHIKR_TYPES,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';
import type { DhikrLibraryItem } from '@/lib/dhikr-content';
import { resumePosition } from '@/lib/dhikr-playback';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { useDhikrStore } from '@/stores/useDhikrStore';
import { toast } from 'sonner';

const TYPE_ICONS: Record<DhikrType, typeof Headphones> = {
  audio: Headphones,
  video: Video,
  text: BookOpen,
};

const EMPTY_GROUPS: Record<DhikrType, DhikrLibraryItem[]> = {
  audio: [],
  video: [],
  text: [],
};

function typeLabel(t: ReturnType<typeof useT>, type: DhikrType): string {
  return t(DHIKR_TYPE_LABEL_KEYS[type]);
}

function languageLabel(t: ReturnType<typeof useT>, language: DhikrLanguage): string {
  return t(DHIKR_LANGUAGE_LABEL_KEYS[language]);
}

export default function DhikrView() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [language, setLanguage] = useState<DhikrLanguage | 'all'>('all');
  const [collection, setCollection] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<DhikrType>('audio');
  const [videoItem, setVideoItem] = useState<DhikrLibraryItem | null>(null);
  const [readItem, setReadItem] = useState<DhikrLibraryItem | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastVideoSaveRef = useRef(0);
  const skipVideoSaveRef = useRef(false);

  const favorites = useDhikrStore((state) => state.favorites);
  const progress = useDhikrStore((state) => state.progress);
  const toggleFavorite = useDhikrStore((state) => state.toggleFavorite);
  const setProgress = useDhikrStore((state) => state.setProgress);
  const clearProgress = useDhikrStore((state) => state.clearProgress);

  useDhikrUserSync();

  const handleSleepExpired = useCallback(() => {
    videoRef.current?.pause();
    toast.info(t('dhikr.sleepExpired'));
  }, [t]);

  const player = useDhikrPlayer({
    onAudioError: () => toast.error(t('dhikr.audioError')),
    onSleepExpired: handleSleepExpired,
  });

  const effectiveQuery = search.trim().length >= 2 ? search : '';
  const searching = search.trim().length >= 2;
  const { data, isLoading, isError, error, refetch, isFetching } = useDhikrLibrary(
    effectiveQuery,
    language,
    { collection }
  );

  const allItems = useMemo(() => {
    if (!data) return [];
    return DHIKR_TYPES.flatMap((type) => data[type]);
  }, [data]);

  const itemById = useMemo(() => {
    const map = new Map<string, DhikrLibraryItem>();
    for (const item of allItems) map.set(item.id, item);
    return map;
  }, [allItems]);

  const groups = useMemo(() => {
    if (!data) return EMPTY_GROUPS;
    if (!favoritesOnly) {
      return {
        audio: data.audio,
        video: data.video,
        text: data.text,
      };
    }
    return {
      audio: data.audio.filter((item) => favorites[item.id]),
      video: data.video.filter((item) => favorites[item.id]),
      text: data.text.filter((item) => favorites[item.id]),
    };
  }, [data, favorites, favoritesOnly]);

  const favoriteItems = useMemo(() => {
    return Object.entries(favorites)
      .sort(([, a], [, b]) => new Date(b).getTime() - new Date(a).getTime())
      .map(([id]) => itemById.get(id))
      .filter((item): item is DhikrLibraryItem => Boolean(item))
      .slice(0, 12);
  }, [favorites, itemById]);

  const continueItems = useMemo(() => {
    return Object.entries(progress)
      .sort(
        ([, a], [, b]) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )
      .map(([id, entry]) => {
        const item = itemById.get(id);
        if (!item) return null;
        if (
          resumePosition(
            entry,
            entry.durationSec,
            DHIKR_RESUME_MIN_SECONDS,
            DHIKR_RESUME_END_MARGIN_SECONDS
          ) <= 0
        ) {
          return null;
        }
        return item;
      })
      .filter((item): item is DhikrLibraryItem => Boolean(item))
      .slice(0, 6);
  }, [progress, itemById]);

  const featuredItems = data?.featured ?? [];
  const collections = data?.collections ?? [];
  const hasAnyGroup = DHIKR_TYPES.some((type) => groups[type].length > 0);

  const playAudio = useCallback(
    (item: DhikrLibraryItem, source: DhikrLibraryItem[]) => {
      player.toggleItem(
        item,
        source.filter((entry) => entry.type === 'audio')
      );
    },
    [player]
  );

  const openVideo = useCallback(
    (item: DhikrLibraryItem) => {
      player.pause();
      setVideoItem(item);
    },
    [player]
  );

  const saveVideoProgress = useCallback(
    (force = false) => {
      const video = videoRef.current;
      if (!video || !videoItem) return;
      if (!force && Date.now() - lastVideoSaveRef.current < 5_000) return;
      lastVideoSaveRef.current = Date.now();
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setProgress(videoItem.id, video.currentTime, video.duration);
      }
    },
    [setProgress, videoItem]
  );

  const closeVideo = useCallback(
    (save = true) => {
      const video = videoRef.current;
      if (video) {
        if (save) {
          saveVideoProgress(true);
        } else {
          skipVideoSaveRef.current = true;
        }
        video.pause();
        video.currentTime = 0;
      }
      setVideoItem(null);
    },
    [saveVideoProgress]
  );

  useEffect(() => {
    if (!videoItem) return;
    const video = videoRef.current;
    if (video) video.playbackRate = player.settings.rate;
  }, [player.settings.rate, videoItem]);

  const renderCard = (item: DhikrLibraryItem, queueSource: DhikrLibraryItem[] = groups[item.type]) => (
    <DhikrCard
      key={item.id}
      item={item}
      isPlaying={player.current?.id === item.id && player.isPlaying}
      isFavorite={Boolean(favorites[item.id])}
      savedProgress={progress[item.id]}
      onListen={(entry) => playAudio(entry, queueSource)}
      onWatch={openVideo}
      onRead={setReadItem}
      onToggleFavorite={(entry) => toggleFavorite(entry.id)}
    />
  );

  const renderGroup = (type: DhikrType) => {
    const items = groups[type];
    if (items.length === 0) {
      const emptyKey = favoritesOnly
        ? 'dhikr.emptyFavorites'
        : type === 'audio'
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
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map((item) => renderCard(item))}
      </div>
    );
  };

  const renderRail = (
    title: string,
    icon: ReactNode,
    items: DhikrLibraryItem[]
  ) => {
    if (items.length === 0) return null;
    return (
      <section className="mb-5">
        <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {icon}
          {title}
        </h2>
        <div className="grid auto-cols-[minmax(250px,280px)] grid-flow-col gap-3 overflow-x-auto pb-1 no-scrollbar">
          {items.map((item) => renderCard(item, items))}
        </div>
      </section>
    );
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
    <div
      className="flex h-full flex-col"
      data-playing={player.current && player.isPlaying ? player.current.id : 'none'}
    >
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

            <div
              className="mb-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar"
              role="group"
              aria-label={t('dhikr.languageFilter')}
            >
              <Button
                type="button"
                size="sm"
                variant={language === 'all' ? 'default' : 'outline'}
                className="h-7 shrink-0 rounded-full px-3 text-[11px] touch-target"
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
                  className="h-7 shrink-0 rounded-full px-3 text-[11px] touch-target"
                  aria-pressed={language === code}
                  onClick={() => setLanguage(code)}
                >
                  {languageLabel(t, code)}
                </Button>
              ))}
            </div>

            {(collections.length > 0 ||
              Object.keys(favorites).length > 0 ||
              favoritesOnly) && (
              <div
                className="mb-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar"
                role="group"
                aria-label={t('dhikr.collectionFilter')}
              >
                <Button
                  type="button"
                  size="sm"
                  variant={collection === null && !favoritesOnly ? 'default' : 'outline'}
                  className="h-7 shrink-0 rounded-full px-3 text-[11px] touch-target"
                  aria-pressed={collection === null && !favoritesOnly}
                  onClick={() => {
                    setCollection(null);
                    setFavoritesOnly(false);
                  }}
                >
                  {t('dhikr.allCollections')}
                </Button>
                {collections.map((entry) => (
                  <Button
                    key={entry.id}
                    type="button"
                    size="sm"
                    variant={collection === entry.id && !favoritesOnly ? 'default' : 'outline'}
                    className="h-7 shrink-0 rounded-full px-3 text-[11px] touch-target"
                    aria-pressed={collection === entry.id && !favoritesOnly}
                    onClick={() => {
                      setCollection(entry.id);
                      setFavoritesOnly(false);
                    }}
                  >
                    {entry.name}
                    <span className="ms-1.5 text-[9px] opacity-70">{entry.itemCount}</span>
                  </Button>
                ))}
                {Object.keys(favorites).length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant={favoritesOnly ? 'default' : 'outline'}
                    className="h-7 shrink-0 gap-1 rounded-full px-3 text-[11px] touch-target"
                    aria-pressed={favoritesOnly}
                    onClick={() => {
                      setFavoritesOnly((value) => !value);
                      setCollection(null);
                      setLanguage('all');
                    }}
                  >
                    <Heart className={cn('h-3 w-3', favoritesOnly && 'fill-current')} />
                    {t('dhikr.favorites')}
                  </Button>
                )}
              </div>
            )}

            {data?.source === 'fallback' && (
              <div className="mb-4 rounded-xl border border-amber-200/70 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-200">
                {t('dhikr.fallbackNotice')}
              </div>
            )}

            {player.current && (
              <DhikrPlayer
                current={player.current}
                isPlaying={player.isPlaying}
                currentTime={player.currentTime}
                duration={player.duration}
                settings={player.settings}
                sleepRemainingSec={player.sleepRemainingSec}
                sleepAtTrackEnd={player.sleepAtTrackEnd}
                isFavorite={Boolean(favorites[player.current.id])}
                onToggle={player.toggle}
                onPrevious={player.previous}
                onNext={player.next}
                onStartOver={player.startOver}
                onSeek={player.seek}
                onRateChange={player.setRate}
                onRepeatChange={player.setRepeatMode}
                onAutoplayChange={player.setAutoplayNext}
                onSleepTimer={player.setSleepTimer}
                onToggleFavorite={() => toggleFavorite(player.current!.id)}
              />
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
              <>
                {!favoritesOnly && (
                  <>
                    {renderRail(
                      t('dhikr.featured'),
                      <Star className="h-3.5 w-3.5" />,
                      featuredItems
                    )}
                    {renderRail(
                      t('dhikr.continueListening'),
                      <Headphones className="h-3.5 w-3.5" />,
                      continueItems
                    )}
                    {renderRail(
                      t('dhikr.favorites'),
                      <Heart className="h-3.5 w-3.5" />,
                      favoriteItems
                    )}
                  </>
                )}

                {collection && !hasAnyGroup ? (
                  <div className="rounded-2xl border border-dashed border-border/70 px-4 py-10 text-center text-sm text-muted-foreground">
                    {t('dhikr.emptyCollection')}
                  </div>
                ) : (
                  <Tabs
                    value={activeTab}
                    onValueChange={(value) => setActiveTab(value as DhikrType)}
                  >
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
              </>
            )}
          </div>
        </div>
      </div>

      <audio ref={player.audioRef} preload="none" className="hidden" {...player.audioHandlers} />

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
                className="max-h-[70dvh] w-full bg-black"
                onLoadedMetadata={() => {
                  const video = videoRef.current;
                  if (!video) return;
                  const entry = useDhikrStore.getState().progress[videoItem.id];
                  const position = resumePosition(
                    entry,
                    entry?.durationSec ?? video.duration,
                    DHIKR_RESUME_MIN_SECONDS,
                    DHIKR_RESUME_END_MARGIN_SECONDS
                  );
                  if (position > 0) video.currentTime = position;
                  video.playbackRate = useDhikrStore.getState().settings.rate;
                }}
                onTimeUpdate={() => saveVideoProgress()}
                onPause={() => {
                  if (skipVideoSaveRef.current) {
                    skipVideoSaveRef.current = false;
                    return;
                  }
                  saveVideoProgress(true);
                }}
                onEnded={() => {
                  clearProgress(videoItem.id);
                  closeVideo(false);
                }}
                onError={() => toast.error(t('dhikr.videoError'))}
              />
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(readItem)} onOpenChange={(open) => !open && setReadItem(null)}>
        <DialogContent className="max-h-[88dvh] max-w-2xl overflow-y-auto">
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
