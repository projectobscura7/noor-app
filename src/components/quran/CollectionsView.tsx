'use client';

import { useState } from 'react';
import { FolderOpen, Plus, Trash2, Bookmark, ChevronRight, BookOpen, Palette } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import { useT } from '@/lib/i18n';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber, toArabicNumerals, COLLECTION_COLORS } from '@/data/surahs';
import type { BookmarkCollection } from '@/lib/quran-types';

export default function CollectionsView() {
  const t = useT();
  const {
    collections, addCollection, removeCollection, updateCollection,
    bookmarks, setCurrentSurah, setCurrentView, setSidebarOpen,
  } = useQuranStore();

  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [selectedColor, setSelectedColor] = useState(COLLECTION_COLORS[0]);
  const [dialogOpen, setDialogOpen] = useState(false);

  const handleCreate = () => {
    if (!newName.trim()) return;
    addCollection({
      id: crypto.randomUUID(),
      name: newName.trim(),
      description: newDesc.trim() || undefined,
      color: selectedColor,
      createdAt: new Date().toISOString(),
    });
    setNewName('');
    setNewDesc('');
    setSelectedColor(COLLECTION_COLORS[0]);
    setDialogOpen(false);
  };

  const handleNavigate = (surahNum: number, ayahNum: number) => {
    setCurrentSurah(surahNum);
    setCurrentView('reader');
    setSidebarOpen(false);
    setTimeout(() => {
      document.getElementById(`ayah-${ayahNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 1500);
  };

  const getBookmarksForCollection = (collectionId: string) => {
    return bookmarks.filter(b => b.collectionId === collectionId);
  };

  const getUncategorizedBookmarks = () => {
    return bookmarks.filter(b => !b.collectionId);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* ═══════════ SINGLE SCROLLABLE CONTAINER ═══════════ */}
      <div className="flex-1 min-h-0 overflow-y-auto">
      {/* ═══════════ HERO SECTION ═══════════ */}
      <div className="bg-gradient-to-br from-[#0c1f2e] via-[#142d3f] to-[#0f2a38] px-4 pt-5 lg:pt-6 pb-7 text-white relative overflow-hidden">
        {/* Subtle Islamic geometric pattern overlay */}
        <div className="absolute inset-0 opacity-[0.04] pointer-events-none" style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23000' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")`
        }} />
        {/* Gradient depth overlay */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/20 pointer-events-none" />
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto relative z-10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold mb-1">{t('quran.collections.title')}</h1>
                <p className="text-cyan-100/80 text-sm sm:text-base">
                  {t('quran.collections.collectionCount', {
                    count: collections.length,
                    plural: collections.length !== 1 ? 's' : '',
                    total: bookmarks.length,
                  })}
                </p>
              </div>
              <span className="text-xl sm:text-2xl font-bold font-arabic text-white/20 hidden sm:block" dir="rtl">المجموعات</span>
            </div>
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button className="bg-white/15 hover:bg-white/25 text-white border-0 rounded-xl h-10 px-4">
                  <Plus className="h-4 w-4 mr-1.5" />
                  <span className="text-sm">{t('quran.collections.new')}</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>{t('quran.collections.newCollection')}</DialogTitle>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="space-y-2">
                    <Label className="text-sm">{t('quran.collections.name')}</Label>
                    <Input
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder={t('quran.collections.namePlaceholder')}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm">{t('quran.collections.description')}</Label>
                    <Input
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder={t('quran.collections.descriptionPlaceholder')}
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm flex items-center gap-1.5">
                      <Palette className="h-3.5 w-3.5" /> {t('quran.collections.color')}
                    </Label>
                    <div className="flex gap-2 flex-wrap">
                      {COLLECTION_COLORS.map((color) => (
                        <button
                          key={color}
                          className="w-7 h-7 rounded-full border-2 transition-all hover:scale-110"
                          style={{
                            backgroundColor: color,
                            borderColor: selectedColor === color ? color : 'transparent',
                            boxShadow: selectedColor === color ? `0 0 0 2px var(--background), 0 0 0 4px ${color}` : 'none',
                          }}
                          onClick={() => setSelectedColor(color)}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline">{t('quran.collections.cancel')}</Button>
                  </DialogClose>
                  <Button
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleCreate}
                    disabled={!newName.trim()}
                  >
                    {t('quran.collections.createCollection')}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-3">
          {collections.length === 0 && getUncategorizedBookmarks().length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center">
                <FolderOpen className="h-9 w-9 text-emerald-400/50" />
              </div>
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{t('quran.collections.noCollectionsYet')}</p>
              <p className="text-xs mt-1.5 text-neutral-500 dark:text-neutral-500 max-w-xs mx-auto leading-relaxed mb-4">
                {t('quran.collections.noCollectionsDesc')}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="text-emerald-600 border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                onClick={() => setDialogOpen(true)}
              >
                <Plus className="h-4 w-4 mr-1.5" />
                {t('quran.collections.createFirstCollection')}
              </Button>
            </div>
          ) : (
            <>
              {collections.map((collection) => {
                const collectionBookmarks = getBookmarksForCollection(collection.id);
                return (
                  <Card key={collection.id} className="border-border/50 overflow-hidden">
                    <div className="p-4">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                            style={{ backgroundColor: `${collection.color}15` }}
                          >
                            <FolderOpen className="h-5 w-5" style={{ color: collection.color }} />
                          </div>
                          <div>
                            <h3 className="font-semibold text-sm">{collection.name}</h3>
                            {collection.description && (
                              <p className="text-[11px] text-muted-foreground mt-0.5">{collection.description}</p>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <Badge variant="secondary" className="text-[10px]">
                            {collectionBookmarks.length} {t('quran.collections.verses')}
                          </Badge>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive/60 hover:text-destructive"
                            onClick={() => removeCollection(collection.id)}
                            aria-label={t('a11y.deleteCollection')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {collectionBookmarks.length > 0 && (
                        <div className="space-y-1.5">
                          {collectionBookmarks.slice(0, 5).map((bm) => {
                            const surahInfo = getSurahByNumber(bm.surahNumber);
                            return (
                              <button
                                key={bm.id}
                                className="w-full flex items-center gap-2.5 p-2 rounded-lg hover:bg-muted/50 transition-colors text-start"
                                onClick={() => handleNavigate(bm.surahNumber, bm.ayahNumber)}
                              >
                                <Bookmark className="h-3.5 w-3.5 flex-shrink-0" style={{ color: collection.color }} />
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-medium truncate">
                                    {surahInfo?.englishName} : {bm.ayahNumber}
                                  </p>
                                  {bm.note && (
                                    <p className="text-[10px] text-muted-foreground truncate">{bm.note}</p>
                                  )}
                                </div>
                                <span className="text-[10px] font-arabic text-muted-foreground">{surahInfo?.name}</span>
                                <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 flex-shrink-0" />
                              </button>
                            );
                          })}
                          {collectionBookmarks.length > 5 && (
                            <p className="text-[10px] text-muted-foreground text-center pt-1">
                              {t('quran.collections.moreVerses', {
                                count: collectionBookmarks.length - 5,
                                plural: collectionBookmarks.length - 5 !== 1 ? 's' : '',
                              })}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}

              {/* Uncategorized bookmarks */}
              {getUncategorizedBookmarks().length > 0 && (
                <div className="mt-4">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2 px-1">
                    {t('quran.collections.uncategorizedBookmarks')}
                  </h3>
                  <Card className="border-border/50">
                    <div className="divide-y divide-border/50">
                      {getUncategorizedBookmarks().map((bm) => {
                        const surahInfo = getSurahByNumber(bm.surahNumber);
                        return (
                          <button
                            key={bm.id}
                            className="w-full flex items-center gap-3 p-3 hover:bg-muted/30 transition-colors text-start"
                            onClick={() => handleNavigate(bm.surahNumber, bm.ayahNumber)}
                          >
                            <Bookmark className="h-4 w-4 text-amber-500 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium truncate">
                                {surahInfo?.englishName} : {bm.ayahNumber}
                              </p>
                              <p className="text-[10px] text-muted-foreground">
                                {new Date(bm.createdAt).toLocaleDateString()}
                              </p>
                            </div>
                            <span className="text-sm font-arabic text-muted-foreground">{surahInfo?.name}</span>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/30" />
                          </button>
                        );
                      })}
                    </div>
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}