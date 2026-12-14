'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookText, Languages } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
import { getSurahByNumber, toArabicNumerals } from '@/data/surahs';
import { Separator } from '@/components/ui/separator';
import { useT } from '@/lib/i18n';

interface TafsirPanelProps {
  surahNumber: number;
  ayahNumber: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Edition = 'en.tafsir.saadi' | 'ar.muyassar';

const EDITIONS: { id: Edition; label: string; labelAr: string; dir: 'ltr' | 'rtl' }[] = [
  { id: 'en.tafsir.saadi', label: "Tafsir As-Sa'di", labelAr: 'تفسير السعدي', dir: 'ltr' },
  { id: 'ar.muyassar', label: 'Tafsir Al-Muyassar', labelAr: 'التفسير الميسر', dir: 'rtl' },
];

export default function TafsirPanel({
  surahNumber,
  ayahNumber,
  open,
  onOpenChange,
}: TafsirPanelProps) {
  const t = useT();
  const [edition, setEdition] = useState<Edition>('en.tafsir.saadi');

  const surahInfo = getSurahByNumber(surahNumber);
  const currentEdition = EDITIONS.find((e) => e.id === edition)!;

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['tafsir', surahNumber, ayahNumber, edition],
    queryFn: async () => {
      const res = await fetch(
        `/api/quran/tafsir/${surahNumber}?ayah=${ayahNumber}&edition=${edition}`
      );
      if (!res.ok) throw new Error('Failed to fetch tafsir');
      return res.json();
    },
    enabled: open,
  });

  const tafsirText = data?.data?.ayah?.text || '';

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-md p-0 overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-emerald-800 px-5 pt-8 pb-5 text-white rounded-b-2xl flex-shrink-0">
          <div className="flex items-start justify-between mb-3">
            <div>
              <SheetTitle className="text-white text-base font-semibold">
                {t('quran.tafsir')}
              </SheetTitle>
              <SheetDescription className="text-emerald-100/80 text-xs mt-0.5">
                {surahInfo?.englishName} — {t('quran.ayahNumber', { number: ayahNumber })}
              </SheetDescription>
            </div>
            <div className="flex items-center gap-1.5 bg-white/10 rounded-lg p-0.5">
              <button
                className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                  edition === 'en.tafsir.saadi'
                    ? 'bg-white/20 text-white font-medium'
                    : 'text-white/60 hover:text-white/90'
                }`}
                onClick={() => setEdition('en.tafsir.saadi')}
              >
                EN
              </button>
              <button
                className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                  edition === 'ar.muyassar'
                    ? 'bg-white/20 text-white font-medium'
                    : 'text-white/60 hover:text-white/90'
                }`}
                onClick={() => setEdition('ar.muyassar')}
              >
                عربي
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {surahInfo && (
              <span className="text-2xl font-arabic" dir="rtl">
                {surahInfo.name}
              </span>
            )}
            <span className="text-white/50">·</span>
            <span className="text-emerald-200 text-sm" dir={currentEdition.dir}>
              {currentEdition.dir === 'rtl' ? currentEdition.labelAr : currentEdition.label}
            </span>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="p-5">
            {/* Edition label badge */}
            <div className="flex items-center gap-2 mb-4">
              <div className="flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2.5 py-1 rounded-full">
                <BookText className="h-3 w-3" />
                <span className="font-medium">{currentEdition.label}</span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/50 px-2.5 py-1 rounded-full">
                <Languages className="h-3 w-3" />
                <span>
                  {surahInfo?.englishName} {ayahNumber}
                  <span className="mr-1 font-arabic text-[11px]" dir="rtl">
                    ({toArabicNumerals(ayahNumber)})
                  </span>
                </span>
              </div>
            </div>

            <Separator className="mb-4" />

            {isLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
              </div>
            ) : isError || !tafsirText ? (
              <div className="text-center py-12">
                <BookText className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
                <p className="text-sm text-muted-foreground">
                  {t('quran.tafsirUnavailable')}
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    // Retry the query, not the whole app.
                    void refetch();
                  }}
                >
                  {t('common.retry')}
                </Button>
              </div>
            ) : (
              <div
                dir={currentEdition.dir}
                className={`leading-[1.9] text-foreground/90 ${
                  currentEdition.dir === 'rtl'
                    ? 'font-arabic text-right text-base'
                    : 'font-serif text-[15px]'
                }`}
              >
                {tafsirText}
              </div>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}