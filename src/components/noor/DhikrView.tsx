'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Check, Copy, MoonStar, Pause, Play, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToday } from '@/hooks/use-today';
import {
  DHIKR_CONTENT,
  dhikrOfTheDay,
  type DhikrContentItem,
} from '@/lib/dhikr-content';
import { useT } from '@/lib/i18n';
import { toast } from 'sonner';

const fadeUp = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3 } },
};

export default function DhikrView() {
  const t = useT();
  const today = useToday();
  const daily = useMemo(() => dhikrOfTheDay(today), [today]);
  const remaining = useMemo(
    () => DHIKR_CONTENT.filter((item) => item.id !== daily.id),
    [daily.id]
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      if (copyTimer.current) window.clearTimeout(copyTimer.current);
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.src = '';
      }
    },
    []
  );

  const copyDhikr = useCallback(
    async (item: DhikrContentItem) => {
      const text = [
        item.arabic,
        item.transliteration,
        t(`dhikr.descriptions.${item.id}`),
        `${t('dhikr.sourceLabel')}: ${item.source}`,
      ].join('\n');

      try {
        if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable');
        await navigator.clipboard.writeText(text);
        setCopiedId(item.id);
        toast.success(t('dhikr.copied'));
        if (copyTimer.current) window.clearTimeout(copyTimer.current);
        copyTimer.current = window.setTimeout(() => {
          setCopiedId((current) => (current === item.id ? null : current));
          copyTimer.current = null;
        }, 1600);
      } catch {
        toast.error(t('common.error'));
      }
    },
    [t]
  );

  const togglePlayback = useCallback(
    (item: DhikrContentItem) => {
      if (!item.audioUrl) return;
      const audio = audioRef.current;
      if (!audio) return;

      if (playingId === item.id) {
        audio.pause();
        setPlayingId(null);
        return;
      }

      audio.pause();
      audio.src = item.audioUrl;
      audio.currentTime = 0;
      void audio
        .play()
        .then(() => setPlayingId(item.id))
        .catch(() => setPlayingId(null));
    },
    [playingId]
  );

  const reportAudioError = useCallback(() => {
    setPlayingId(null);
    toast.error(t('dhikr.audioError'));
  }, [t]);

  return (
    <div className="flex h-full flex-col" data-playing={playingId ?? 'none'}>
      <audio
        ref={audioRef}
        preload="none"
        onEnded={() => setPlayingId(null)}
        onError={reportAudioError}
        className="hidden"
      />
      <div className="reader-scroll flex-1 overflow-y-auto">
        <div className="px-4 pb-10 sm:px-6">
          <div className="mx-auto max-w-3xl lg:max-w-4xl">
            <motion.header
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="pb-5 pt-6"
            >
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t('dhikr.title')}
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">{t('dhikr.subtitle')}</p>
            </motion.header>

            {/* ── Dhikr of the day ── */}
            <motion.section
              variants={fadeUp}
              initial="hidden"
              animate="show"
              className="mb-6"
            >
              <article className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-5 text-white shadow-xl shadow-navy-950/20 sm:p-7">
                <div className="islamic-pattern-star pointer-events-none absolute inset-0 opacity-20" />
                <div className="pointer-events-none absolute -end-12 -top-16 h-52 w-52 rounded-full bg-blue-400/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 -start-10 h-52 w-52 rounded-full bg-amber-300/10 blur-3xl" />

                <div className="relative flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/80 backdrop-blur-sm">
                    <Sparkles className="h-3 w-3" />
                    {t('dhikr.ofTheDay')}
                  </span>
                  <MoonStar className="h-5 w-5 text-amber-200/70" aria-hidden="true" />
                </div>

                <div className="relative mt-6">
                  <p
                    className={`font-arabic leading-loose text-white ${
                      daily.arabic.length > 40 ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
                    }`}
                    lang="ar"
                    dir="rtl"
                  >
                    {daily.arabic}
                  </p>
                  <p className="mt-3 text-sm font-medium text-amber-200/90">
                    {daily.transliteration}
                  </p>
                  <p className="mt-2 text-base leading-relaxed text-white/85">
                    {t(`dhikr.descriptions.${daily.id}`)}
                  </p>
                </div>

                <div className="relative mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 font-medium text-white/80">
                    <Sparkles className="h-3 w-3 text-amber-200/80" />
                    {t(`dhikr.reward.${daily.id}`)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-white/55">
                    <BookOpen className="h-3 w-3" />
                    {t('dhikr.sourceLabel')}: {daily.source}
                  </span>
                </div>

                <div className="relative mt-5 flex flex-wrap gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 hover:text-white"
                    onClick={() => togglePlayback(daily)}
                    aria-pressed={playingId === daily.id}
                  >
                    {playingId === daily.id ? (
                      <Pause className="h-3.5 w-3.5 me-1.5" />
                    ) : (
                      <Play className="h-3.5 w-3.5 me-1.5" />
                    )}
                    {playingId === daily.id ? t('dhikr.pause') : t('dhikr.listen')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 rounded-xl bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15 hover:text-white"
                    onClick={() => void copyDhikr(daily)}
                  >
                    {copiedId === daily.id ? (
                      <Check className="h-3.5 w-3.5 me-1.5 text-emerald-300" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 me-1.5" />
                    )}
                    {copiedId === daily.id ? t('dhikr.copied') : t('dhikr.copy')}
                  </Button>
                </div>
              </article>
            </motion.section>

            {/* ── The rest of the catalogue ── */}
            <motion.section variants={fadeUp} initial="hidden" animate="show">
              <h2 className="mb-3 px-0.5 text-sm font-semibold text-foreground">
                {t('dhikr.allAdhkar')}
              </h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {remaining.map((item) => (
                  <li
                    key={item.id}
                    className="flex h-full flex-col rounded-2xl bg-card p-4 shadow-sm transition-shadow hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p
                          className={`font-arabic leading-relaxed text-foreground ${
                            item.arabic.length > 40 ? 'text-lg' : 'text-xl'
                          }`}
                          lang="ar"
                          dir="rtl"
                        >
                          {item.arabic}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-muted-foreground">
                          {item.transliteration}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        {item.audioUrl && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                            onClick={() => togglePlayback(item)}
                            aria-label={`${t(playingId === item.id ? 'dhikr.pause' : 'dhikr.listen')}: ${item.transliteration}`}
                            aria-pressed={playingId === item.id}
                          >
                            {playingId === item.id ? (
                              <Pause className="h-3.5 w-3.5" />
                            ) : (
                              <Play className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-foreground"
                          onClick={() => void copyDhikr(item)}
                          aria-label={`${t('dhikr.copy')}: ${item.transliteration}`}
                        >
                          {copiedId === item.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    </div>

                    <p className="mt-3 text-sm text-foreground">
                      {t(`dhikr.descriptions.${item.id}`)}
                    </p>

                    <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-3 text-[10px]">
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-amber-800 dark:text-amber-300">
                        <Sparkles className="h-3 w-3" />
                        {t(`dhikr.reward.${item.id}`)}
                      </span>
                      <span className="inline-flex items-center gap-1 text-muted-foreground">
                        <BookOpen className="h-3 w-3" />
                        {item.source}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </motion.section>
          </div>
        </div>
      </div>
    </div>
  );
}
