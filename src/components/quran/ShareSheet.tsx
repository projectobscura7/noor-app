'use client';

import { useState, useCallback } from 'react';
import { Copy, ImageIcon, Share2, Bookmark, BookmarkCheck, Check } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { getSurahByNumber, toArabicNumerals } from '@/data/surahs';
import { useQuranStore } from '@/stores/useQuranStore';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n';
import { copyImageBlob, downloadBlob, renderAyahCard } from '@/lib/ayah-card-image';

interface ShareSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  surahNumber: number;
  ayahNumber: number;
  arabicText: string;
  translationText?: string;
}

interface ShareOption {
  id: string;
  icon: React.ReactNode;
  label: string;
  description: string;
  action: () => void;
}

function formatVerseText(
  surahNumber: number,
  ayahNumber: number,
  arabicText: string,
  translationText?: string
): string {
  const surahInfo = getSurahByNumber(surahNumber);
  const surahName = surahInfo?.englishName || `Surah ${surahNumber}`;

  let text = '';

  // Include Bismillah for surahs other than 1 and 9
  if (surahNumber !== 1 && surahNumber !== 9) {
    text += 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ\n';
  }

  text += `${arabicText}`;

  if (translationText) {
    text += `\n\n"${translationText}"`;
  }

  text += `\n— ${surahName} (Ayah ${ayahNumber})`;

  return text;
}

export default function ShareSheet({
  open,
  onOpenChange,
  surahNumber,
  ayahNumber,
  arabicText,
  translationText,
}: ShareSheetProps) {
  const t = useT();
  const [actionState, setActionState] = useState<Record<string, 'idle' | 'success'>>({});
  const { addBookmark, removeBookmark, isBookmarked, bookmarks } = useQuranStore();

  const surahInfo = getSurahByNumber(surahNumber);
  const surahName = surahInfo?.englishName || `Surah ${surahNumber}`;
  const surahArabicName = surahInfo?.name || '';
  const isBookmarkedVerse = isBookmarked(surahNumber, ayahNumber);

  const getFormattedText = useCallback(() => {
    return formatVerseText(surahNumber, ayahNumber, arabicText, translationText);
  }, [surahNumber, ayahNumber, arabicText, translationText]);

  const showSuccess = useCallback((id: string, message: string) => {
    setActionState(prev => ({ ...prev, [id]: 'success' }));
    toast.success(message);
    setTimeout(() => {
      setActionState(prev => ({ ...prev, [id]: 'idle' }));
    }, 2000);
  }, []);

  const handleCopyText = useCallback(() => {
    const text = getFormattedText();
    navigator.clipboard.writeText(text).then(() => {
      showSuccess('copy', t('quran.verseCopiedClipboard'));
    }).catch(() => {
      toast.error(t('quran.copyFailed'));
    });
  }, [getFormattedText, showSuccess, t]);

  const handleCopyImage = useCallback(async () => {
    try {
      const { blob } = await renderAyahCard({
        arabic: arabicText,
        translation: translationText,
        reference: `${surahName} · ${t('quran.ayahNumber', { number: ayahNumber })}`,
        surahArabicName,
        brand: 'Noor',
      });
      if (await copyImageBlob(blob)) {
        showSuccess('image', t('quran.verseImageCopied'));
      } else {
        downloadBlob(blob, `noor-${surahNumber}-${ayahNumber}.png`);
        showSuccess('image', t('quran.verseImageDownloaded'));
      }
    } catch {
      toast.error(t('quran.imageExportFailed'));
    }
  }, [arabicText, translationText, surahName, surahArabicName, surahNumber, ayahNumber, showSuccess, t]);

  const handleShare = useCallback(() => {
    const text = getFormattedText();
    if (navigator.share) {
      navigator.share({
        title: `Quran - ${surahName} (${ayahNumber})`,
        text,
      }).catch(() => {
        // User cancelled share or not supported
      });
    } else {
      handleCopyText();
    }
    onOpenChange(false);
  }, [getFormattedText, handleCopyText, onOpenChange, surahName, ayahNumber]);

  const handleBookmark = useCallback(() => {
    const existing = bookmarks.find(
      b => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber
    );
    if (existing) {
      removeBookmark(existing.id!);
      showSuccess('bookmark', t('quran.toastBookmarkRemoved'));
    } else {
      addBookmark({
        id: `bookmark-${surahNumber}-${ayahNumber}-${Date.now()}`,
        surahNumber,
        ayahNumber,
        createdAt: new Date().toISOString(),
      });
      showSuccess('bookmark', t('quran.toastVerseBookmarked'));
    }
  }, [surahNumber, ayahNumber, bookmarks, addBookmark, removeBookmark, showSuccess, t]);

  const options: ShareOption[] = [
    {
      id: 'copy',
      icon: actionState.copy === 'success' ? (
        <Check className="h-5 w-5 text-emerald-600" />
      ) : (
        <Copy className="h-5 w-5" />
      ),
      label: t('quran.copyText'),
      description: t('quran.formattedVerseText'),
      action: handleCopyText,
    },
    {
      id: 'image',
      icon: actionState.image === 'success' ? (
        <Check className="h-5 w-5 text-emerald-600" />
      ) : (
        <ImageIcon className="h-5 w-5" />
      ),
      label: t('quran.copyImage'),
      description: t('quran.textWithDecoration'),
      action: handleCopyImage,
    },
    {
      id: 'share',
      icon: <Share2 className="h-5 w-5" />,
      label: t('quran.share'),
      description: t('quran.shareViaSystem'),
      action: handleShare,
    },
    {
      id: 'bookmark',
      icon: actionState.bookmark === 'success' ? (
        <Check className="h-5 w-5 text-emerald-600" />
      ) : isBookmarkedVerse ? (
        <BookmarkCheck className="h-5 w-5 text-emerald-600" />
      ) : (
        <Bookmark className="h-5 w-5" />
      ),
      label: t('quran.bookmark'),
      description: isBookmarkedVerse ? t('quran.removeBookmark') : t('quran.saveVerse'),
      action: handleBookmark,
    },
  ];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-2xl max-h-[85dvh] overflow-y-auto">
        <SheetHeader className="text-center pb-2">
          <SheetTitle className="text-base">{t('quran.shareVerseTitle')}</SheetTitle>
          <SheetDescription>
            {surahArabicName && (
              <span className="font-arabic text-foreground/80" dir="rtl">{surahArabicName}</span>
            )}
            {surahArabicName && ' · '}
            {surahName} — {t('quran.ayahNumber', { number: ayahNumber })}
            <span className="font-arabic text-foreground/50 mr-1" dir="rtl">
              {toArabicNumerals(ayahNumber)}
            </span>
          </SheetDescription>
        </SheetHeader>

        <div className="px-4 pb-6 space-y-4">
          {/* Preview Card */}
          <div className="relative rounded-xl border border-border/60 bg-muted/30 p-4 sm:p-5 overflow-hidden">
            {/* Emerald left border gradient */}
            <div className="absolute start-0 top-0 bottom-0 w-[3px] bg-gradient-to-b from-emerald-400 via-emerald-600 to-emerald-500 rounded-s-xl" />

            <div className="ps-3">
              {/* Arabic Text */}
              <p
                className="font-arabic text-right leading-[2] text-foreground/90 mb-3"
                dir="rtl"
                style={{ fontSize: '22px' }}
              >
                {arabicText}
              </p>

              {/* Translation */}
              {translationText && (
                <p className="text-muted-foreground text-sm leading-relaxed mb-3 italic">
                  &ldquo;{translationText}&rdquo;
                </p>
              )}

              {/* Surah reference */}
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground/60">
                  {surahName} · {t('quran.ayahNumber', { number: ayahNumber })}
                </span>
                {surahArabicName && (
                  <span className="font-arabic text-xs text-muted-foreground/50" dir="rtl">
                    {surahArabicName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Share Options Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {options.map((option) => (
              <button
                key={option.id}
                onClick={option.action}
                className="flex flex-col items-center gap-2 rounded-xl border border-border/60 bg-background p-4 transition-all duration-200 hover:bg-muted/60 hover:border-border hover:shadow-sm active:scale-[0.97] cursor-pointer"
              >
                <div className="flex items-center justify-center h-10 w-10 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400">
                  {option.icon}
                </div>
                <div className="text-center">
                  <p className="text-sm font-medium text-foreground">{option.label}</p>
                  <p className="text-[11px] text-muted-foreground/70 mt-0.5">
                    {option.description}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}