'use client';

import { useState, useRef } from 'react';
import { Bookmark, Trash2, BookOpen, MessageSquare, FolderPlus, ChevronRight, Download, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { useT } from '@/lib/i18n';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose,
} from '@/components/ui/dialog';
import { useQuranStore } from '@/stores/useQuranStore';
import { getSurahByNumber, COLLECTION_COLORS } from '@/data/surahs';

export default function BookmarksView() {
  const t = useT();
  const { bookmarks, removeBookmark, setCurrentSurah, setCurrentView, setSidebarOpen, addBookmark, collections, addCollection } = useQuranStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedBookmark, setSelectedBookmark] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);

  const sortedBookmarks = [...bookmarks].sort((a, b) =>
    new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  const handleNavigate = (surahNum: number, ayahNum: number) => {
    setCurrentSurah(surahNum);
    setCurrentView('reader');
    setSidebarOpen(false);
    setTimeout(() => {
      document.getElementById(`ayah-${ayahNum}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 1500);
  };

  const handleSaveNote = (id: string) => {
    const bm = bookmarks.find(b => b.id === id);
    if (bm) {
      addBookmark({ ...bm, note: note.trim() || undefined, createdAt: bm.createdAt });
      setSelectedBookmark(null);
      setNote('');
    }
  };

  const handleAssignToCollection = (bookmarkId: string, collectionId: string) => {
    const bm = bookmarks.find(b => b.id === bookmarkId);
    if (bm) {
      addBookmark({ ...bm, collectionId, createdAt: bm.createdAt });
      setAssignDialogOpen(false);
    }
  };

  const handleExport = () => {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      bookmarks,
      collections,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quran-bookmarks-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t('quran.toastBookmarksExported'));
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        if (!data.bookmarks || !Array.isArray(data.bookmarks)) {
          toast.error('Invalid bookmark file');
          return;
        }
        let importedBm = 0;
        let importedCol = 0;
        for (const bm of data.bookmarks) {
          if (!bookmarks.some(b => b.surahNumber === bm.surahNumber && b.ayahNumber === bm.ayahNumber)) {
            addBookmark(bm);
            importedBm++;
          }
        }
        if (data.collections && Array.isArray(data.collections)) {
          for (const col of data.collections) {
            if (!collections.some(c => c.name === col.name)) {
              addCollection(col);
              importedCol++;
            }
          }
        }
        toast.success(`Imported ${importedBm} bookmarks and ${importedCol} collections`);
      } catch {
        toast.error('Failed to read file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-3">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold">{t('quran.bookmarks')}</h1>
                <p className="text-cyan-100/80 text-sm sm:text-base">
                  {bookmarks.length} {t('quran.verse')}{bookmarks.length !== 1 ? 's' : ''}
                </p>
              </div>
              <span className="text-xl sm:text-2xl font-bold font-arabic text-white/20 hidden sm:block" dir="rtl">العلامات المرجعية</span>
            </div>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                onClick={handleExport}
              >
                <Download className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="text-white/80 hover:text-white hover:bg-white/10 h-8 w-8"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" />
              </Button>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImport}
          />
        </div>
      </div>

      <div className="px-4 py-4">
        <div className="max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-2">
          {sortedBookmarks.length === 0 ? (
            <div className="text-center py-20 text-muted-foreground">
              <div className="w-20 h-20 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 flex items-center justify-center">
                <Bookmark className="h-9 w-9 text-amber-400/50" />
              </div>
              <p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">{t('quran.noBookmarks')}</p>
              <p className="text-xs mt-1.5 text-neutral-500 dark:text-neutral-500 max-w-xs mx-auto leading-relaxed">
                {t('quran.noBookmarksDesc')}
              </p>
            </div>
          ) : (
            sortedBookmarks.map((bm) => {
              const surahInfo = getSurahByNumber(bm.surahNumber);
              const collection = bm.collectionId ? collections.find(c => c.id === bm.collectionId) : null;

              return (
                <Card key={bm.id} className="group border-border/40 hover:shadow-md transition-all duration-200">
                  <div className="p-3.5">
                    <div className="flex items-start gap-3">
                      <div className="flex-shrink-0 mt-0.5">
                        <div
                          className="w-9 h-9 rounded-xl flex items-center justify-center"
                          style={{ backgroundColor: collection ? `${collection.color}15` : 'rgba(245, 158, 11, 0.08)' }}
                        >
                          <Bookmark className="h-4 w-4" style={{ color: collection?.color || '#d97706' }} />
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-0.5">
                          <button
                            className="font-semibold text-sm hover:text-emerald-600 transition-colors"
                            onClick={() => handleNavigate(bm.surahNumber, bm.ayahNumber)}
                          >
                            {surahInfo?.englishName} : {bm.ayahNumber}
                          </button>
                          <span className="text-xs font-arabic text-muted-foreground" dir="rtl">
                            {surahInfo?.name}
                          </span>
                        </div>

                        {bm.note && (
                          <p className="text-xs text-muted-foreground mt-1 bg-muted/40 rounded-lg px-2.5 py-1.5 line-clamp-2">
                            {bm.note}
                          </p>
                        )}

                        <div className="flex items-center gap-2 mt-1.5">
                          {collection && (
                            <Badge variant="secondary" className="text-[9px] h-4 px-1.5" style={{ backgroundColor: `${collection.color}20`, color: collection.color }}>
                              {collection.name}
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground/60">
                            {new Date(bm.createdAt).toLocaleDateString('en-US', {
                              month: 'short', day: 'numeric', year: 'numeric',
                            })}
                          </span>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Dialog open={selectedBookmark === bm.id} onOpenChange={(open) => { if (!open) setSelectedBookmark(null); }}>
                          <DialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => { setSelectedBookmark(bm.id ?? ''); setNote(bm.note ?? ''); }}>
                              <MessageSquare className="h-3.5 w-3.5" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="sm:max-w-md">
                            <DialogHeader>
                              <DialogTitle>{t('quran.addNote')}</DialogTitle>
                            </DialogHeader>
                            <p className="text-sm text-muted-foreground">
                              {surahInfo?.englishName} : {bm.ayahNumber}
                            </p>
                            <Input
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                              placeholder={t('quran.addNote') + '...'}
                              className="h-10"
                            />
                            <DialogFooter>
                              <DialogClose asChild>
                                <Button variant="outline">{t('common.cancel')}</Button>
                              </DialogClose>
                              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white" onClick={() => handleSaveNote(bm.id!)}>
                                {t('common.save')}
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>

                        {collections.length > 0 && (
                          <Dialog open={assignDialogOpen && selectedBookmark === `assign-${bm.id}`} onOpenChange={(open) => { if (!open) setSelectedBookmark(null); }}>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground" onClick={() => setSelectedBookmark(`assign-${bm.id}`)}>
                                <FolderPlus className="h-3.5 w-3.5" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-sm">
                              <DialogHeader>
                                <DialogTitle>{t('quran.collections.title')}</DialogTitle>
                              </DialogHeader>
                              <div className="space-y-1.5 py-2">
                                <button
                                  className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 text-left text-sm text-muted-foreground"
                                  onClick={() => { addBookmark({ ...bm, collectionId: undefined, createdAt: bm.createdAt }); setAssignDialogOpen(false); setSelectedBookmark(null); }}
                                >
                                  <span className="text-xs">Uncategorized</span>
                                </button>
{collections.map(col => (
                                    <button
                                      key={col.id}
                                      className="w-full flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 text-left text-sm"
                                      onClick={() => {
                                        // @ts-ignore
                                        handleAssignToCollection(bm.id, col.id);
                                      }}
                                    >
                                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: col.color }} />
                                    <span>{col.name}</span>
                                  </button>
                                ))}
                              </div>
                            </DialogContent>
                          </Dialog>
                        )}

                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive/60 hover:text-destructive"
                          onClick={() => removeBookmark(bm.id!)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      </div>
      </div>
    </div>
  );
}