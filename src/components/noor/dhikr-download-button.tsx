'use client';

import { useEffect, useState } from 'react';
import { Check, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  downloadDhikrMedia,
  isDhikrMediaDownloaded,
  isDownloadableDhikrMedia,
  removeDhikrMediaDownload,
} from '@/lib/dhikr-offline';
import { useT } from '@/lib/i18n';

type DownloadState = 'checking' | 'idle' | 'downloading' | 'downloaded' | 'removing';

export function DhikrDownloadButton({
  url,
  title,
}: {
  url: string | null | undefined;
  title: string;
}) {
  const t = useT();
  const [state, setState] = useState<DownloadState>('checking');
  const mediaUrl = isDownloadableDhikrMedia(url) ? url : null;

  useEffect(() => {
    let cancelled = false;
    if (!mediaUrl) {
      setState('idle');
      return;
    }
    void isDhikrMediaDownloaded(mediaUrl).then((downloaded) => {
      if (!cancelled) setState(downloaded ? 'downloaded' : 'idle');
    });
    return () => {
      cancelled = true;
    };
  }, [mediaUrl]);

  if (!mediaUrl) return null;

  const busy = state === 'checking' || state === 'downloading' || state === 'removing';
  const label =
    state === 'downloaded'
      ? `${t('dhikr.removeDownload')}: ${title}`
      : `${t('dhikr.download')}: ${title}`;

  const handleClick = async () => {
    if (busy) return;
    if (state === 'downloaded') {
      setState('removing');
      await removeDhikrMediaDownload(mediaUrl);
      setState('idle');
      toast.success(t('dhikr.downloadRemoved'));
      return;
    }

    setState('downloading');
    try {
      await downloadDhikrMedia(mediaUrl);
      setState('downloaded');
      toast.success(t('dhikr.downloaded'));
    } catch {
      setState('idle');
      toast.error(t('dhikr.downloadError'));
    }
  };

  return (
    <Button
      size="icon"
      variant="outline"
      className="h-8 w-8 touch-target"
      aria-label={label}
      title={label}
      disabled={busy}
      onClick={() => void handleClick()}
    >
      {state === 'downloading' || state === 'removing' || state === 'checking' ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : state === 'downloaded' ? (
        <Check className="h-3.5 w-3.5" />
      ) : (
        <Download className="h-3.5 w-3.5" />
      )}
    </Button>
  );
}
