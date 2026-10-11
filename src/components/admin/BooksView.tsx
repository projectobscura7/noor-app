'use client';

import { useState, useCallback, useRef } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  Trash2,
  Loader2,
  BookOpen,
  Star,
  Pencil,
  Search,
  X,
  FileText,
  HardDrive,
  FolderOpen,
  AlertCircle,
  Download,
} from 'lucide-react';
import { normalizeLanguage } from '@/lib/book-languages';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';

// --- Types ---

interface Ebook {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  category: string;
  language: string;
  pages: number | null;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  coverUrl: string | null;
  featured: boolean;
  downloads: number;
  createdAt: string;
  updatedAt: string;
}

// --- Constants ---

const CATEGORIES = [
  'General',
  'Quran Studies',
  'Hadith',
  'Fiqh',
  'Seerah',
  'Aqeedah',
  'Tafsir',
  'Islamic History',
  'Dua & Dhikr',
  'Marriage & Family',
  'Children',
  'Spirituality',
  'Arabic Language',
];

const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ar', label: 'Arabic' },
  { value: 'az', label: 'Azerbaijani' },
  { value: 'ur', label: 'Urdu' },
  { value: 'ms', label: 'Malay' },
  { value: 'tr', label: 'Turkish' },
  { value: 'fr', label: 'French' },
  { value: 'id', label: 'Indonesian' },
  { value: 'bn', label: 'Bengali' },
  { value: 'other', label: 'Other' },
];

const ACCEPTED_EXTENSIONS = '.pdf,.epub,.txt,.doc,.docx';

// --- Helpers ---

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getGradientForCategory(category: string): string {
  const map: Record<string, string> = {
    'Quran Studies': 'from-emerald-500 to-teal-600',
    'Hadith': 'from-amber-500 to-orange-600',
    'Fiqh': 'from-sky-500 to-cyan-600',
    'Seerah': 'from-rose-500 to-pink-600',
    'Aqeedah': 'from-violet-500 to-purple-600',
    'Tafsir': 'from-teal-500 to-emerald-600',
    'Islamic History': 'from-stone-500 to-stone-700',
    'Dua & Dhikr': 'from-emerald-400 to-emerald-600',
    'Marriage & Family': 'from-rose-400 to-rose-600',
    'Children': 'from-yellow-400 to-amber-500',
    'Spirituality': 'from-indigo-400 to-violet-500',
    'Arabic Language': 'from-sky-400 to-blue-600',
  };
  return map[category] || 'from-emerald-500 to-emerald-700';
}

function getFileIcon(mimeType: string) {
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === 'application/epub+zip') return 'EPUB';
  if (mimeType.includes('word')) return 'DOC';
  if (mimeType === 'text/plain') return 'TXT';
  return 'FILE';
}

// --- Animation Variants ---

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.06 } },
};
const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] as any } },
} as any;

// --- Component ---

export default function BooksView() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Upload form state
  const [showUpload, setShowUpload] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadAuthor, setUploadAuthor] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadCategory, setUploadCategory] = useState('General');
  const [uploadLanguage, setUploadLanguage] = useState('en');
  const [uploadPages, setUploadPages] = useState('');
  const [uploadFeatured, setUploadFeatured] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Search & filter
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');

  // Edit dialog
  const [editTarget, setEditTarget] = useState<Ebook | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editAuthor, setEditAuthor] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editLanguage, setEditLanguage] = useState('');
  const [editPages, setEditPages] = useState('');
  const [editFeatured, setEditFeatured] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Ebook | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Featured toggle pending
  const [togglingFeatured, setTogglingFeatured] = useState<string | null>(null);

  // Fetch books
  const { data: books, isLoading } = useQuery<Ebook[]>({
    queryKey: ['admin-ebooks'],
    queryFn: () =>
      fetch('/api/admin/ebooks', {
        headers: { Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}` },
      }).then((r) => {
        if (!r.ok) throw new Error('Failed to load ebooks');
        return r.json();
      }),
  });

  // Filtered books
  const filteredBooks = (books ?? []).filter((book) => {
    const matchesSearch =
      !searchQuery ||
      book.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (book.author ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = filterCategory === 'all' || book.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  // Computed stats
  const totalBooks = books?.length ?? 0;
  const totalSize = (books ?? []).reduce((sum, b) => sum + b.fileSize, 0);
  const featuredCount = (books ?? []).filter((b) => b.featured).length;
  const categoryCount = new Set((books ?? []).map((b) => b.category)).size;

  // --- Upload handlers ---

  const resetUploadForm = useCallback(() => {
    setUploadTitle('');
    setUploadAuthor('');
    setUploadDescription('');
    setUploadCategory('General');
    setUploadLanguage('en');
    setUploadPages('');
    setUploadFeatured(false);
    setSelectedFile(null);
  }, []);

  const handleFileDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) setSelectedFile(file);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  }, []);

  const handleUpload = useCallback(async () => {
    if (!uploadTitle.trim()) {
      toast.error('Title is required');
      return;
    }
    if (!selectedFile) {
      toast.error('Please select a file');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('title', uploadTitle.trim());
      if (uploadAuthor.trim()) formData.append('author', uploadAuthor.trim());
      if (uploadDescription.trim()) formData.append('description', uploadDescription.trim());
      formData.append('category', uploadCategory);
      formData.append('language', uploadLanguage);
      if (uploadPages) formData.append('pages', uploadPages);
      formData.append('featured', String(uploadFeatured));
      formData.append('file', selectedFile);

      const res = await fetch('/api/admin/ebooks', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}` },
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Upload failed');
      }

      toast.success('Book uploaded successfully');
      resetUploadForm();
      setShowUpload(false);
      queryClient.invalidateQueries({ queryKey: ['admin-ebooks'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  }, [
    uploadTitle, uploadAuthor, uploadDescription, uploadCategory,
    uploadLanguage, uploadPages, uploadFeatured, selectedFile,
    resetUploadForm, queryClient,
  ]);

  // --- Edit handlers ---

  const openEditDialog = useCallback((book: Ebook) => {
    setEditTarget(book);
    setEditTitle(book.title);
    setEditAuthor(book.author ?? '');
    setEditDescription(book.description ?? '');
    setEditCategory(book.category);
    setEditLanguage(normalizeLanguage(book.language));
    setEditPages(book.pages?.toString() ?? '');
    setEditFeatured(book.featured);
  }, []);

  const handleEditSave = useCallback(async () => {
    if (!editTarget) return;
    if (!editTitle.trim()) {
      toast.error('Title is required');
      return;
    }

    setIsSaving(true);
    try {
      const body: Record<string, unknown> = {
        title: editTitle.trim(),
        author: editAuthor.trim() || null,
        description: editDescription.trim() || null,
        category: editCategory,
        language: editLanguage,
        pages: editPages ? parseInt(editPages, 10) : null,
        featured: editFeatured,
      };

      const res = await fetch(`/api/admin/ebooks/${editTarget.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error('Update failed');

      toast.success('Book updated successfully');
      setEditTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-ebooks'] });
    } catch {
      toast.error('Failed to update book');
    } finally {
      setIsSaving(false);
    }
  }, [editTarget, editTitle, editAuthor, editDescription, editCategory, editLanguage, editPages, editFeatured, queryClient]);

  // --- Delete handler ---

  const handleDelete = useCallback(async () => {
    if (!deleteTarget) return;

    setIsDeleting(true);
    try {
      const res = await fetch(`/api/admin/ebooks/${deleteTarget.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}` },
      });

      if (!res.ok) throw new Error('Delete failed');

      toast.success('Book deleted successfully');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-ebooks'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
    } catch {
      toast.error('Failed to delete book');
    } finally {
      setIsDeleting(false);
    }
  }, [deleteTarget, queryClient]);

  // --- Featured toggle ---

  const handleFeaturedToggle = useCallback(async (book: Ebook) => {
    setTogglingFeatured(book.id);
    try {
      const res = await fetch(`/api/admin/ebooks/${book.id}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('noor-admin-token')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ featured: !book.featured }),
      });

      if (!res.ok) throw new Error('Toggle failed');

      toast.success(book.featured ? 'Removed from featured' : 'Added to featured');
      queryClient.invalidateQueries({ queryKey: ['admin-ebooks'] });
    } catch {
      toast.error('Failed to toggle featured status');
    } finally {
      setTogglingFeatured(null);
    }
  }, [queryClient]);

  // --- Loading state ---

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-5">
                <Skeleton className="h-9 w-9 rounded-xl mb-3" />
                <Skeleton className="h-7 w-16 mb-1" />
                <Skeleton className="h-4 w-24" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Card>
          <CardContent className="p-6">
            <Skeleton className="h-10 w-full mb-4" />
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full mb-2" />
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  // --- Render ---

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* Stats Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            title: 'Total Books',
            value: totalBooks,
            icon: BookOpen,
            color: 'text-emerald-600 bg-emerald-50 dark:text-emerald-400 dark:bg-emerald-500/10',
          },
          {
            title: 'Total Size',
            value: formatSize(totalSize),
            icon: HardDrive,
            color: 'text-amber-600 bg-amber-50 dark:text-amber-400 dark:bg-amber-500/10',
          },
          {
            title: 'Featured',
            value: featuredCount,
            icon: Star,
            color: 'text-rose-600 bg-rose-50 dark:text-rose-400 dark:bg-rose-500/10',
          },
          {
            title: 'Categories',
            value: categoryCount,
            icon: FolderOpen,
            color: 'text-violet-600 bg-violet-50 dark:text-violet-400 dark:bg-violet-500/10',
          },
        ].map((stat) => {
          const Icon = stat.icon;
          return (
            <motion.div key={stat.title} variants={item}>
              <Card className="hover:shadow-md transition-shadow">
                <CardContent className="p-5">
                  <div className={`p-2.5 rounded-xl ${stat.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="mt-4">
                    <p className="text-2xl font-bold text-stone-900 dark:text-white">{stat.value}</p>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{stat.title}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Upload Toggle */}
      <motion.div variants={item}>
        {!showUpload ? (
          <Button
            onClick={() => setShowUpload(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
          >
            <Upload className="w-4 h-4" />
            Upload New Book
          </Button>
        ) : (
          <Card className="border-2 border-emerald-200 dark:border-emerald-800">
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base font-semibold flex items-center gap-2">
                  <Upload className="w-4 h-4 text-emerald-600" />
                  Upload New Ebook
                </CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={() => {
                    setShowUpload(false);
                    resetUploadForm();
                  }}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* File Drop Zone */}
              <div
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/5'
                    : selectedFile
                      ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50/30 dark:bg-emerald-500/5'
                      : 'border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
                }`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                {selectedFile ? (
                  <div className="flex items-center justify-center gap-3">
                    <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-500/10">
                      <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    </div>
                    <div className="text-left">
                      <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{selectedFile.name}</p>
                      <p className="text-xs text-stone-400">{formatSize(selectedFile.size)}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 ml-2"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedFile(null);
                      }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-stone-400 mx-auto mb-2" />
                    <p className="text-sm font-medium text-stone-600 dark:text-stone-400">
                      Drop file here or click to browse
                    </p>
                    <p className="text-xs text-stone-400 mt-1">PDF, EPUB, TXT, DOC, DOCX</p>
                  </>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                accept={ACCEPTED_EXTENSIONS}
                onChange={handleFileSelect}
              />

              {/* Form Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="book-title">
                    Title <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="book-title"
                    placeholder="Book title"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="book-author">Author</Label>
                  <Input
                    id="book-author"
                    placeholder="Author name"
                    value={uploadAuthor}
                    onChange={(e) => setUploadAuthor(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="book-desc">Description</Label>
                <Textarea
                  id="book-desc"
                  placeholder="Brief description of the book..."
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  className="min-h-[80px]"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Category</Label>
                  <Select value={uploadCategory} onValueChange={setUploadCategory}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-60 overflow-y-auto">
                      {CATEGORIES.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Language</Label>
                  <Select value={uploadLanguage} onValueChange={setUploadLanguage}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((lang) => (
                        <SelectItem key={lang.value} value={lang.value}>
                          {lang.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="book-pages">Pages</Label>
                  <Input
                    id="book-pages"
                    type="number"
                    placeholder="e.g. 250"
                    value={uploadPages}
                    onChange={(e) => setUploadPages(e.target.value)}
                    min={0}
                  />
                </div>
                <div className="flex items-end gap-2 pb-0.5">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="book-featured"
                      checked={uploadFeatured}
                      onCheckedChange={setUploadFeatured}
                    />
                    <Label htmlFor="book-featured" className="cursor-pointer whitespace-nowrap">
                      Featured
                    </Label>
                  </div>
                </div>
              </div>

              {/* Upload Button */}
              <div className="flex justify-end">
                <Button
                  onClick={handleUpload}
                  disabled={isUploading || !uploadTitle.trim() || !selectedFile}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 min-w-[140px]"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      Upload Book
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}
      </motion.div>

      {/* Books List */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-emerald-600" />
                All Books
                <Badge variant="secondary" className="ml-1 text-xs">
                  {filteredBooks.length}
                </Badge>
              </CardTitle>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-none sm:w-60">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-stone-400" />
                  <Input
                    placeholder="Search books..."
                    className="pl-9 h-9"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      className="absolute right-2.5 top-1/2 -translate-y-1/2"
                      onClick={() => setSearchQuery('')}
                    >
                      <X className="w-3.5 h-3.5 text-stone-400 hover:text-stone-600" />
                    </button>
                  )}
                </div>
                <Select value={filterCategory} onValueChange={setFilterCategory}>
                  <SelectTrigger className="w-[140px] h-9">
                    <SelectValue placeholder="Category" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 overflow-y-auto">
                    <SelectItem value="all">All Categories</SelectItem>
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {filteredBooks.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-stone-400">
                <div className="w-16 h-16 rounded-2xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center mb-4">
                  <BookOpen className="w-8 h-8 opacity-30" />
                </div>
                <p className="text-sm font-medium">
                  {books && books.length > 0 ? 'No matching books found' : 'No books uploaded yet'}
                </p>
                <p className="text-xs mt-1 mb-4">
                  {books && books.length > 0
                    ? 'Try adjusting your search or filter'
                    : 'Upload your first ebook to get started'}
                </p>
                {(!books || books.length === 0) && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowUpload(true)}
                    className="gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload First Book
                  </Button>
                )}
              </div>
            ) : (
              <div className="max-h-[500px] overflow-y-auto space-y-2 pr-1">
                <AnimatePresence>
                  {filteredBooks.map((book) => (
                    <motion.div
                      key={book.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      className="group flex items-center gap-3 p-3 rounded-xl bg-stone-50 dark:bg-stone-800/50 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
                    >
                      {/* Cover/Icon */}
                      <div
                        className={`w-11 h-14 rounded-lg bg-gradient-to-br ${getGradientForCategory(book.category)} flex items-center justify-center shrink-0 shadow-sm`}
                      >
                        <span className="text-[9px] font-bold text-white/90 leading-tight">
                          {getFileIcon(book.mimeType)}
                        </span>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-stone-800 dark:text-stone-200 truncate">
                            {book.title}
                          </h4>
                          {book.featured && (
                            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                          )}
                        </div>
                        {book.author && (
                          <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                            {book.author}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-4">
                            {book.category}
                          </Badge>
                          <span className="text-[10px] text-stone-400 uppercase">
                            {book.language}
                          </span>
                          <span className="text-[10px] text-stone-400">
                            {formatSize(book.fileSize)}
                          </span>
                          {book.pages && (
                            <span className="text-[10px] text-stone-400">
                              {book.pages} pages
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Downloads */}
                      <div className="hidden sm:flex flex-col items-center shrink-0">
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                          {book.downloads}
                        </span>
                        <span className="text-[10px] text-stone-400 flex items-center gap-0.5">
                          <Download className="w-2.5 h-2.5" />
                          downloads
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <div
                          className="flex items-center justify-center"
                          title={book.featured ? 'Remove from featured' : 'Add to featured'}
                        >
                          <button
                            className="p-1.5 rounded-md hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
                            disabled={togglingFeatured === book.id}
                            onClick={() => handleFeaturedToggle(book)}
                          >
                            {togglingFeatured === book.id ? (
                              <Loader2 className="w-4 h-4 text-stone-400 animate-spin" />
                            ) : (
                              <Star
                                className={`w-4 h-4 ${
                                  book.featured
                                    ? 'text-amber-500 fill-amber-500'
                                    : 'text-stone-300 dark:text-stone-600'
                                }`}
                              />
                            )}
                          </button>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                          onClick={() => openEditDialog(book)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-stone-400 hover:text-red-600 dark:hover:text-red-400"
                          onClick={() => setDeleteTarget(book)}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>

      {/* Edit Dialog */}
      <Dialog open={!!editTarget} onOpenChange={(open) => !open && setEditTarget(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="w-4 h-4 text-emerald-600" />
              Edit Book
            </DialogTitle>
            <DialogDescription>Update book metadata</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="edit-title">
                Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="edit-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-author">Author</Label>
              <Input
                id="edit-author"
                value={editAuthor}
                onChange={(e) => setEditAuthor(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-desc">Description</Label>
              <Textarea
                id="edit-desc"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="min-h-[80px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={editCategory} onValueChange={setEditCategory}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="max-h-60 overflow-y-auto">
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Language</Label>
                <Select value={editLanguage} onValueChange={setEditLanguage}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LANGUAGES.map((lang) => (
                      <SelectItem key={lang.value} value={lang.value}>
                        {lang.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-pages">Pages</Label>
                <Input
                  id="edit-pages"
                  type="number"
                  value={editPages}
                  onChange={(e) => setEditPages(e.target.value)}
                  min={0}
                />
              </div>
              <div className="flex items-center gap-2 pb-1">
                <Switch
                  id="edit-featured"
                  checked={editFeatured}
                  onCheckedChange={setEditFeatured}
                />
                <Label htmlFor="edit-featured" className="cursor-pointer">
                  Featured
                </Label>
              </div>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button
              onClick={handleEditSave}
              disabled={isSaving || !editTitle.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-500" />
              Delete Book
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{deleteTarget?.title}&rdquo;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={isDeleting}
              className="gap-1.5"
            >
              {isDeleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}