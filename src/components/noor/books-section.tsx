'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, BookOpen, Download, X, FileText,
  Grid, List, BookMarked, Eye, Bookmark, CheckCircle,
  Trash2, Send, Loader2, RotateCcw
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import type { Ebook, EbookSort } from '@/lib/ebook-types';
import { getLanguageInfo, normalizeLanguage } from '@/lib/book-languages';
import { useEbookLibrary } from '@/hooks/use-ebook-library';
import { useT } from '@/lib/i18n';
import { useBookNotesStore } from '@/stores/useBookNotesStore';
import { PdfReader } from '@/components/noor/pdf-reader';
import { ContentReader } from '@/components/noor/content-reader';

const COVER_COLORS = [
  'from-emerald-600 to-teal-700',
  'from-amber-600 to-orange-700',
  'from-rose-600 to-pink-700',
  'from-violet-600 to-purple-700',
  'from-sky-600 to-cyan-700',
  'from-lime-600 to-green-700',
  'from-red-600 to-rose-700',
  'from-indigo-600 to-blue-700',
];

function getCoverColor(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = title.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COVER_COLORS[Math.abs(hash) % COVER_COLORS.length];
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

/** Cover image when the DB row has one; otherwise the title-gradient icon. */
function BookCoverArtwork({
  book,
  iconClassName = 'w-7 h-7 text-white/70',
}: {
  book: Ebook;
  iconClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (book.coverUrl && !failed) {
    return (
      <>
        <img
          src={book.coverUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
        <div className="absolute inset-0 bg-black/35" />
      </>
    );
  }

  return <BookOpen className={`${iconClassName} relative z-10`} />;
}

export function BooksSection() {
  const t = useT();
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('All');
  const [activeLanguage, setActiveLanguage] = useState('All');
  const [sort, setSort] = useState<EbookSort>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [readingBook, setReadingBook] = useState<Ebook | null>(null);
  const [pdfReaderBook, setPdfReaderBook] = useState<Ebook | null>(null);
  const [contentReaderBook, setContentReaderBook] = useState<Ebook | null>(null);
  const [noteText, setNoteText] = useState('');

  const {
    ebooks,
    featured,
    categories,
    languages,
    total,
    isPending,
    isFetching,
    isPlaceholderData,
    isError,
    isFetchNextPageError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useEbookLibrary({
    search,
    category: activeCategory,
    language: activeLanguage,
    sort,
  });

  const hasActiveFilters =
    search.trim().length > 0 ||
    activeCategory !== 'All' ||
    activeLanguage !== 'All' ||
    sort !== 'newest';

  const clearFilters = () => {
    setSearch('');
    setActiveCategory('All');
    setActiveLanguage('All');
    setSort('newest');
  };

  const categoryTotal = categories.reduce((sum, category) => sum + category.count, 0);
  const languageTotal = languages.reduce((sum, language) => sum + language.count, 0);
  const loading = isPending;
  const initialError = isError && ebooks.length === 0;

  // Book notes store
  const {
    addNote,
    deleteNote,
    getNotesForBook,
    setMark,
    removeMark,
    isBookmarked,
    isFinished,
  } = useBookNotesStore();

  const handleDownload = (ebook: Ebook) => {
    if (!ebook.fileUrl) {
      toast.info(t('books.noFileAttached'));
      return;
    }
    // The download route handles tracking, local attachment streaming and the
    // external-URL allowlist.
    window.open(`/api/ebooks/${ebook.id}/download`, '_blank', 'noopener');
    toast.success(t('books.bookOpened'));
  };

  const handleReadContent = (ebook: Ebook) => {
    if (!ebook.content || ebook.content.trim().length === 0) {
      toast.info(t('books.noContent'));
      return;
    }
    setContentReaderBook(ebook);
  };

  const handleReadPdf = (ebook: Ebook) => {
    if (!ebook.fileUrl) {
      toast.info(t('books.noFileAttached'));
      return;
    }
    setPdfReaderBook(ebook);
  };

  const handleToggleBookmark = (ebookId: string) => {
    if (isBookmarked(ebookId)) {
      removeMark(ebookId, 'bookmark');
    } else {
      setMark(ebookId, 'bookmark');
    }
  };

  const handleToggleFinished = (ebookId: string) => {
    if (isFinished(ebookId)) {
      removeMark(ebookId, 'finished');
    } else {
      setMark(ebookId, 'finished');
    }
  };

  const handleAddNote = () => {
    if (!readingBook) return;
    const text = noteText.trim();
    if (!text) return;
    addNote(readingBook.id, text);
    setNoteText('');
    toast.success(t('books.noteAdded'));
  };

  const handleDeleteNote = (noteId: string) => {
    deleteNote(noteId);
    toast.success(t('books.noteDeleted'));
  };

  const bookNotes = readingBook ? getNotesForBook(readingBook.id) : [];
  const readingBookIsBookmarked = readingBook ? isBookmarked(readingBook.id) : false;
  const readingBookIsFinished = readingBook ? isFinished(readingBook.id) : false;

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">{t('books.title')}</h2>
          <p
            className="text-xs text-muted-foreground"
            aria-live="polite"
            aria-busy={isFetching}
          >
            {total} {t('books.booksAvailable')}
            {isFetching && (
              <Loader2 className="ms-1.5 inline h-3 w-3 animate-spin" aria-hidden="true" />
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={sort} onValueChange={(value) => setSort(value as EbookSort)}>
            <SelectTrigger className="h-8 w-[160px] text-xs" aria-label={t('books.sortBy')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t('books.sortNewest')}</SelectItem>
              <SelectItem value="title">{t('books.sortTitle')}</SelectItem>
              <SelectItem value="downloads">{t('books.sortDownloads')}</SelectItem>
            </SelectContent>
          </Select>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 gap-1 px-2 text-xs"
              onClick={clearFilters}
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              {t('books.clearFilters')}
            </Button>
          )}
          {/* View Toggle */}
          <div className="flex items-center bg-muted rounded-lg p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label={t('books.gridView')}
              aria-pressed={viewMode === 'grid'}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'grid' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label={t('books.listView')}
              aria-pressed={viewMode === 'list'}
              className={`p-1.5 rounded-md transition-colors ${viewMode === 'list' ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder={t('books.searchPlaceholder')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="ps-9"
        />
      </div>

      {/* Category Filter */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 scrollbar-none"
        role="group"
        aria-label={t('books.categories')}
      >
        <Button
          type="button"
          size="sm"
          variant={activeCategory === 'All' ? 'default' : 'secondary'}
          className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
          aria-label={`${t('common.all')}: ${t('books.categories')} (${categoryTotal})`}
          aria-pressed={activeCategory === 'All'}
          onClick={() => setActiveCategory('All')}
        >
          {t('common.all')} ({categoryTotal})
        </Button>
        {categories.map((category) => (
          <Button
            key={category.name}
            type="button"
            size="sm"
            variant={activeCategory === category.name ? 'default' : 'secondary'}
            className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
            aria-pressed={activeCategory === category.name}
            onClick={() => setActiveCategory(category.name)}
          >
            {category.name} ({category.count})
          </Button>
        ))}
        {activeCategory !== 'All' &&
          !categories.some((category) => category.name === activeCategory) && (
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
              aria-pressed
              onClick={() => setActiveCategory('All')}
            >
              {activeCategory} (0)
            </Button>
          )}
      </div>

      {/* Language Filter — derived from the database catalog */}
      <div
        className="flex gap-2 overflow-x-auto pb-1 scrollbar-none"
        role="group"
        aria-label={t('books.languages')}
      >
        <Button
          type="button"
          size="sm"
          variant={activeLanguage === 'All' ? 'default' : 'outline'}
          className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
          aria-label={`${t('common.all')}: ${t('books.languages')} (${languageTotal})`}
          aria-pressed={activeLanguage === 'All'}
          onClick={() => setActiveLanguage('All')}
        >
          {t('common.all')} ({languageTotal})
        </Button>
        {languages.map((language) => (
          <Button
            key={language.code}
            type="button"
            size="sm"
            variant={activeLanguage === language.code ? 'default' : 'outline'}
            className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
            aria-pressed={activeLanguage === language.code}
            onClick={() => setActiveLanguage(language.code)}
          >
            <span className="text-[10px] opacity-70" aria-hidden="true">
              {language.flag}
            </span>
            {language.nativeName} ({language.count})
          </Button>
        ))}
        {activeLanguage !== 'All' &&
          !languages.some((language) => language.code === activeLanguage) && (
            <Button
              type="button"
              size="sm"
              variant="default"
              className="h-8 shrink-0 rounded-full px-3 text-xs touch-target"
              aria-pressed
              onClick={() => setActiveLanguage('All')}
            >
              <span className="text-[10px] opacity-70" aria-hidden="true">
                {getLanguageInfo(activeLanguage).flag}
              </span>
              {getLanguageInfo(activeLanguage).nativeName} (0)
            </Button>
          )}
      </div>

      {/* Featured Section */}
      {activeCategory === 'All' && activeLanguage === 'All' && !search.trim() && featured.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-accent" />
            {t('books.featuredBooks')}
          </h3>
          <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
            {featured.map(book => (
              <motion.div
                key={book.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <button
                  onClick={() => setReadingBook(book)}
                  className="block w-32 shrink-0 text-start"
                  data-testid="ebook-featured-card"
                >
                  <div className={`w-32 h-44 rounded-xl bg-gradient-to-br ${getCoverColor(book.title)} flex flex-col items-center justify-center p-3 shadow-md book-card relative overflow-hidden`}>
                    <div className="absolute inset-0 bg-black/10" />
                    {/* Bookmark indicator */}
                    {isBookmarked(book.id) && (
                      <div className="absolute top-2 left-2 z-20">
                        <Bookmark className="w-4 h-4 text-emerald-300 fill-emerald-300" />
                      </div>
                    )}
                    {/* Finished indicator */}
                    {isFinished(book.id) && (
                      <div className="absolute top-2 right-2 z-20">
                        <CheckCircle className="w-4 h-4 text-emerald-300" />
                      </div>
                    )}
                    <BookCoverArtwork book={book} iconClassName="w-6 h-6 text-white/80 mb-2" />
                    <p className="text-[11px] font-semibold text-white text-center leading-tight relative z-10 line-clamp-3">{book.title}</p>
                    <p className="text-[9px] text-white/70 mt-1 relative z-10">{book.author}</p>
                  </div>
                </button>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Books Grid/List */}
      {initialError ? (
        <div role="alert" className="text-center py-16">
          <BookOpen className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-sm font-medium mb-1">{t('books.errorTitle')}</p>
          <p className="text-xs text-muted-foreground/70 mb-3">
            {t('books.errorDescription')}
          </p>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void refetch()}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t('common.retry')}
          </Button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="overflow-hidden">
              <div className="h-48 bg-muted animate-pulse" />
              <div className="p-3 space-y-2">
                <div className="h-4 bg-muted rounded animate-pulse" />
                <div className="h-3 bg-muted rounded animate-pulse w-2/3" />
              </div>
            </Card>
          ))}
        </div>
      ) : total === 0 ? (
        <div className="text-center py-16">
          <BookOpen className="w-12 h-12 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-sm font-medium mb-1">
            {hasActiveFilters ? t('books.noResultsTitle') : t('books.noBooksAvailable')}
          </p>
          <p className="text-xs text-muted-foreground/70">
            {hasActiveFilters
              ? t('books.noResultsDescription')
              : t('books.noBooksAvailableDescription')}
          </p>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" className="mt-3" onClick={clearFilters}>
              {t('books.clearFilters')}
            </Button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div
          className={`grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 ${
            isPlaceholderData ? 'opacity-60' : ''
          }`}
          aria-busy={isFetching}
        >
          {ebooks.map((book, i) => (
            <motion.div
              key={book.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.3) }}
            >
              <Card
                className="overflow-hidden book-card group cursor-pointer"
                onClick={() => setReadingBook(book)}
                data-testid="ebook-card"
              >
                <div className={`h-40 sm:h-48 bg-gradient-to-br ${getCoverColor(book.title)} flex flex-col items-center justify-center p-3 relative overflow-hidden`}>
                  <div className="absolute inset-0 bg-black/5" />
                  {/* Bookmark indicator */}
                  {isBookmarked(book.id) && (
                    <div className="absolute top-2 left-2 z-20">
                      <Bookmark className="w-4 h-4 text-emerald-300 fill-emerald-300" />
                    </div>
                  )}
                  {/* Finished indicator */}
                  {isFinished(book.id) && (
                    <div className="absolute top-2 right-2 z-20">
                      <CheckCircle className="w-4 h-4 text-emerald-300" />
                    </div>
                  )}
                  <BookCoverArtwork book={book} iconClassName="w-7 h-7 text-white/70 mb-2" />
                  <p className="text-[11px] sm:text-xs font-bold text-white text-center leading-tight relative z-10 line-clamp-3">{book.title}</p>
                  <p className="text-[9px] text-white/60 mt-1 relative z-10">{book.author}</p>
                  {book.isFeatured && (
                    <Badge className="absolute bottom-2 right-2 text-[8px] px-1.5 py-0 bg-accent text-accent-foreground border-0">
                      {t('books.featured')}
                    </Badge>
                  )}
                </div>
                <div className="p-3">
                  <p className="text-xs font-semibold line-clamp-1">{book.title}</p>
                  <p className="text-[10px] text-muted-foreground">{book.author}</p>
                  <div className="flex items-center justify-between mt-2">
                    <Badge variant="secondary" className="text-[9px] px-1.5 py-0">{book.category}</Badge>
                    {book.pages > 0 && <span className="text-[10px] text-muted-foreground">{book.pages} {t('books.pagesShort')}</span>}
                  </div>
                </div>
              </Card>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="space-y-2" aria-busy={isFetching}>
          {ebooks.map((book, i) => (
            <motion.div
              key={book.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: Math.min(i * 0.02, 0.2) }}
            >
              <Card
                className="overflow-hidden cursor-pointer hover:bg-muted/50 transition-colors"
                onClick={() => setReadingBook(book)}
                data-testid="ebook-card"
              >
                <CardContent className="p-3 flex items-center gap-3">
                  <div className={`w-12 h-16 rounded-lg bg-gradient-to-br ${getCoverColor(book.title)} flex items-center justify-center shrink-0 relative overflow-hidden`}>
                    <BookCoverArtwork book={book} iconClassName="w-5 h-5 text-white/80" />
                    {/* Bookmark dot */}
                    {isBookmarked(book.id) && (
                      <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-emerald-500 border-2 border-background" />
                    )}
                    {/* Finished dot */}
                    {isFinished(book.id) && (
                      <div className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-background flex items-center justify-center">
                        <CheckCircle className="w-2 h-2 text-white" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold truncate">{book.title}</p>
                      {book.isFeatured && <span className="text-[8px] text-accent">★</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">{book.author}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className="text-[9px] px-1.5 py-0">{book.category}</Badge>
                      {book.pages > 0 && <span className="text-[10px] text-muted-foreground">{book.pages} {t('books.pages')}</span>}
                      {book.fileSize > 0 && <span className="text-[10px] text-muted-foreground">{formatFileSize(book.fileSize)}</span>}
                    </div>
                  </div>
                  {book.fileUrl && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 touch-target"
                      aria-label={`${t('books.downloadAria')} ${book.title}`}
                      onClick={(e) => { e.stopPropagation(); handleDownload(book); }}
                    >
                      <Download className="w-4 h-4" />
                    </Button>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      )}

      {isError && ebooks.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
        >
          <span>{t('books.errorDescription')}</span>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs"
            onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}
          >
            {t('common.retry')}
          </Button>
        </div>
      )}

      {hasNextPage && (
        <div className="flex justify-center pt-1">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            {isFetchingNextPage ? t('books.loadingMore') : t('books.loadMore')}
            {!isFetchingNextPage && (
              <span className="text-muted-foreground">({total - ebooks.length})</span>
            )}
          </Button>
        </div>
      )}

      {/* Book Reader Modal */}
      <AnimatePresence>
        {readingBook && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-background"
          >
            <div className="h-full flex flex-col">
              {/* Reader Header */}
              <div className="flex items-center justify-between px-4 h-12 border-b border-border bg-background shrink-0">
                <Button variant="ghost" size="sm" onClick={() => setReadingBook(null)} className="gap-1">
                  <X className="w-4 h-4" />
                  <span className="hidden sm:inline">{t('common.back')}</span>
                </Button>
                <div className="text-center flex-1 px-4">
                  <p className="text-sm font-semibold truncate">{readingBook.title}</p>
                  <p className="text-[10px] text-muted-foreground">{readingBook.author}</p>
                </div>
                {readingBook.fileUrl && (
                  <Button variant="ghost" size="sm" onClick={() => handleDownload(readingBook)} className="gap-1 shrink-0">
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">{t('common.download')}</span>
                  </Button>
                )}
              </div>

              {/* Reader Content */}
              <div className="flex-1 overflow-y-auto p-6 max-w-3xl mx-auto w-full">
                {/* Cover */}
                <div className="flex justify-center mb-8">
                  <div className={`w-48 h-64 rounded-2xl bg-gradient-to-br ${getCoverColor(readingBook.title)} flex flex-col items-center justify-center p-5 shadow-2xl relative overflow-hidden`}>
                    <BookCoverArtwork book={readingBook} iconClassName="w-10 h-10 text-white/80 mb-3" />
                    <p className="text-sm font-bold text-white text-center relative z-10">{readingBook.title}</p>
                    <p className="text-xs text-white/70 mt-2 relative z-10">{readingBook.author}</p>
                  </div>
                </div>

                {/* Book Info */}
                <div className="space-y-4 mb-6">
                  <div>
                    <h2 className="text-2xl font-bold mb-1">{readingBook.title}</h2>
                    <p className="text-muted-foreground">{t('common.by')} {readingBook.author}</p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="secondary">{readingBook.category}</Badge>
                    <Badge variant="secondary">{getLanguageInfo(readingBook.languageCode || normalizeLanguage(readingBook.language)).nativeName}</Badge>
                    {readingBook.pages > 0 && <Badge variant="secondary">{readingBook.pages} {t('books.pages')}</Badge>}
                  </div>

                  {readingBook.description && (
                    <p className="text-sm text-muted-foreground leading-relaxed">{readingBook.description}</p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-2 mb-6">
                  {/* Read Content (rich text) — shown when content is available */}
                  {readingBook.content && readingBook.content.trim().length > 0 && (
                    <Button
                      onClick={() => handleReadContent(readingBook)}
                      size="sm"
                      className="gap-1.5 bg-primary hover:bg-primary/90"
                    >
                      <BookOpen className="w-4 h-4" />
                      {t('books.readContent')}
                    </Button>
                  )}
                  {/* Read PDF — shown when file is available */}
                  {readingBook.fileUrl && (
                    <Button
                      onClick={() => handleReadPdf(readingBook)}
                      variant={readingBook.content && readingBook.content.trim().length > 0 ? 'outline' : 'default'}
                      size="sm"
                      className={
                        readingBook.content && readingBook.content.trim().length > 0
                          ? 'gap-1.5'
                          : 'gap-1.5 bg-primary hover:bg-primary/90'
                      }
                    >
                      <FileText className="w-4 h-4" />
                      {t('books.readPdf')}
                    </Button>
                  )}
                  <Button
                    variant={readingBookIsBookmarked ? 'default' : 'outline'}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => handleToggleBookmark(readingBook.id)}
                  >
                    <Bookmark className={`w-4 h-4 ${readingBookIsBookmarked ? 'fill-current' : ''}`} />
                    {readingBookIsBookmarked ? t('books.bookmarked') : t('books.bookmark')}
                  </Button>
                  <Button
                    variant={readingBookIsFinished ? 'default' : 'outline'}
                    size="sm"
                    className="gap-1.5"
                    onClick={() => handleToggleFinished(readingBook.id)}
                  >
                    <CheckCircle className={`w-4 h-4 ${readingBookIsFinished ? 'fill-current' : ''}`} />
                    {readingBookIsFinished ? t('books.finished') : t('books.markAsFinished')}
                  </Button>
                  {readingBook.fileUrl && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5"
                      onClick={() => handleDownload(readingBook)}
                    >
                      <Eye className="w-4 h-4" />
                      {t('common.open')}
                    </Button>
                  )}
                </div>

                {/* File Info */}
                {readingBook.fileUrl ? (
                  <Card className="p-4 mb-6">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                        <FileText className="w-6 h-6 text-primary" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{readingBook.fileName}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatFileSize(readingBook.fileSize)} · {readingBook.downloads} {t('books.downloads')}
                        </p>
                      </div>
                      <Button onClick={() => handleDownload(readingBook)} size="sm" className="gap-1.5">
                        <Eye className="w-4 h-4" />
                        {t('common.open')}
                      </Button>
                    </div>
                  </Card>
                ) : (
                  <Card className="p-8 text-center mb-6">
                    <FileText className="w-10 h-10 mx-auto text-muted-foreground/40 mb-3" />
                    <p className="text-sm text-muted-foreground">{t('books.noFileAttached')}</p>
                  </Card>
                )}

                {/* Notes Section */}
                <Card className="p-4 mb-6">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      {t('books.myNotes')}
                      <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                        {bookNotes.length}
                      </Badge>
                    </h3>
                  </div>

                  <p className="text-[10px] text-muted-foreground mb-3">{t('books.savedNotes')}</p>

                  {/* Notes List */}
                  {bookNotes.length === 0 ? (
                    <div className="text-center py-6">
                      <FileText className="w-8 h-8 mx-auto text-muted-foreground/30 mb-2" />
                      <p className="text-xs text-muted-foreground">{t('books.noNotesYet')}</p>
                      <p className="text-[10px] text-muted-foreground/70 mt-0.5">{t('books.noNotesDesc')}</p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto mb-3">
                      {bookNotes.map(note => (
                        <div
                          key={note.id}
                          className="flex items-start gap-2 p-2 rounded-lg border-s-2 border-s-emerald-500 bg-muted/30"
                        >
                          <div className="flex-1 min-w-0">
                            {note.highlight && (
                              <p className="text-[10px] text-muted-foreground italic mb-0.5 line-clamp-1">&ldquo;{note.highlight}&rdquo;</p>
                            )}
                            <p className="text-xs leading-relaxed">{note.text}</p>
                            <p className="text-[10px] text-muted-foreground/60 mt-1">
                              {new Date(note.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 shrink-0 text-muted-foreground hover:text-destructive touch-target"
                            aria-label={t('books.deleteNote')}
                            onClick={() => handleDeleteNote(note.id)}
                          >
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Note Input */}
                  <div className="flex gap-2">
                    <Input
                      placeholder={t('books.notePlaceholder')}
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          handleAddNote();
                        }
                      }}
                      className="text-xs"
                    />
                    <Button
                      size="sm"
                      onClick={handleAddNote}
                      disabled={!noteText.trim()}
                      className="shrink-0 gap-1"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t('books.addNote')}</span>
                    </Button>
                  </div>
                </Card>

                {/* Additional Info */}
                <div className="mt-4 space-y-3">
                  <h3 className="text-sm font-semibold">{t('books.bookDetails')}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <Card className="p-3">
                      <p className="text-[10px] text-muted-foreground uppercase">{t('books.category')}</p>
                      <p className="text-sm font-medium">{readingBook.category}</p>
                    </Card>
                    <Card className="p-3">
                      <p className="text-[10px] text-muted-foreground uppercase">{t('books.language')}</p>
                      <p className="text-sm font-medium">{getLanguageInfo(readingBook.languageCode || normalizeLanguage(readingBook.language)).nativeName}</p>
                    </Card>
                    <Card className="p-3">
                      <p className="text-[10px] text-muted-foreground uppercase">{t('books.pages')}</p>
                      <p className="text-sm font-medium">{readingBook.pages || t('books.notAvailable')}</p>
                    </Card>
                    <Card className="p-3">
                      <p className="text-[10px] text-muted-foreground uppercase">{t('books.added')}</p>
                      <p className="text-sm font-medium">{readingBook.createdAt ? new Date(readingBook.createdAt).toLocaleDateString() : t('books.recently')}</p>
                    </Card>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* PDF Reader Modal — custom PDF viewer with themes */}
      <PdfReader
        ebook={pdfReaderBook}
        onClose={() => setPdfReaderBook(null)}
      />

      {/* Content Reader Modal — styled rich text reader with themes */}
      <ContentReader
        ebook={contentReaderBook}
        onClose={() => setContentReaderBook(null)}
      />
    </div>
  );
}