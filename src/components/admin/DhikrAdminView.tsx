'use client';

import { useEffect, useMemo, useState } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  BookOpen,
  FileAudio,
  FileVideo,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { AdminApiError, adminFetch, adminJson } from '@/lib/admin-client';
import type { AdminDhikrItem } from '@/lib/dhikr-admin';
import type { AdminDhikrCollection } from '@/lib/dhikr-collection';
import DhikrCollectionsManager from '@/components/admin/DhikrCollectionsManager';
import {
  DHIKR_LANGUAGES,
  DHIKR_MAX_FILE_BYTES,
  DHIKR_MEDIA_FORMATS,
  DHIKR_TYPES,
  type DhikrLanguage,
  type DhikrType,
} from '@/lib/dhikr-config';

const PAGE_SIZE = 20;

const LANGUAGE_LABELS: Record<DhikrLanguage, string> = {
  ar: 'Arabic',
  en: 'English',
  az: 'Azerbaijani',
};

interface FormState {
  type: DhikrType;
  title: string;
  description: string;
  language: DhikrLanguage;
  arabic: string;
  transliteration: string;
  translation: string;
  source: string;
  body: string;
  published: boolean;
  featured: boolean;
  featuredOrder: number;
  collectionIds: string[];
  sortOrder: number;
  file: File | null;
}

function blankForm(type: DhikrType = 'audio'): FormState {
  return {
    type,
    title: '',
    description: '',
    language: 'en',
    arabic: '',
    transliteration: '',
    translation: '',
    source: '',
    body: '',
    published: true,
    featured: false,
    featuredOrder: 0,
    collectionIds: [],
    sortOrder: 0,
    file: null,
  };
}

function formFromItem(item: AdminDhikrItem): FormState {
  return {
    type: item.type,
    title: item.title,
    description: item.description ?? '',
    language: item.language,
    arabic: item.arabic ?? '',
    transliteration: item.transliteration ?? '',
    translation: item.translation ?? '',
    source: item.source ?? '',
    body: item.body ?? '',
    published: item.published,
    featured: item.featured,
    featuredOrder: item.featuredOrder ?? 0,
    collectionIds: item.collections.map((collection) => collection.id),
    sortOrder: item.sortOrder,
    file: null,
  };
}

function typeIcon(type: DhikrType) {
  if (type === 'audio') return <FileAudio className="h-4 w-4" />;
  if (type === 'video') return <FileVideo className="h-4 w-4" />;
  return <BookOpen className="h-4 w-4" />;
}

function mediaAccept(type: DhikrType): string | undefined {
  if (type === 'text') return undefined;
  const formats = DHIKR_MEDIA_FORMATS[type];
  return [...formats.extensions, ...Object.values(formats.mimeByExtension)].join(',');
}

function readableSize(bytes: number | null): string {
  if (!bytes) return '';
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default function DhikrAdminView() {
  const queryClient = useQueryClient();
  const [adminTab, setAdminTab] = useState<'content' | 'collections'>('content');
  const [searchInput, setSearchInput] = useState('');
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState('all');
  const [featuredFilter, setFeaturedFilter] = useState('all');
  const [collectionFilter, setCollectionFilter] = useState('all');
  const [offset, setOffset] = useState(0);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminDhikrItem | null>(null);
  const [form, setForm] = useState<FormState>(() => blankForm());
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminDhikrItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(searchInput.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setOffset(0);
  }, [q, typeFilter, languageFilter, publishedFilter, featuredFilter, collectionFilter]);

  const collectionsQuery = useQuery({
    queryKey: ['admin-dhikr-collections'],
    queryFn: () =>
      adminJson<{ items: AdminDhikrCollection[] }>('/api/admin/dhikr/collections'),
  });
  const collections = collectionsQuery.data?.items ?? [];

  const queryKey = useMemo(
    () => [
      'admin-dhikr',
      q,
      typeFilter,
      languageFilter,
      publishedFilter,
      featuredFilter,
      collectionFilter,
      offset,
    ],
    [
      q,
      typeFilter,
      languageFilter,
      publishedFilter,
      featuredFilter,
      collectionFilter,
      offset,
    ]
  );

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String(offset),
      });
      if (q) params.set('q', q);
      if (typeFilter !== 'all') params.set('type', typeFilter);
      if (languageFilter !== 'all') params.set('language', languageFilter);
      if (publishedFilter !== 'all') params.set('published', publishedFilter);
      if (featuredFilter !== 'all') params.set('featured', featuredFilter);
      if (collectionFilter !== 'all') params.set('collection', collectionFilter);
      return adminJson<{ items: AdminDhikrItem[]; total: number }>(
        `/api/admin/dhikr?${params.toString()}`
      );
    },
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];
  const total = data?.total ?? 0;

  const openCreate = () => {
    setEditing(null);
    setForm(blankForm());
    setEditorOpen(true);
  };

  const openEdit = (item: AdminDhikrItem) => {
    setEditing(item);
    setForm(formFromItem(item));
    setEditorOpen(true);
  };

  const closeEditor = () => {
    if (saving) return;
    setEditorOpen(false);
    setEditing(null);
    setForm(blankForm());
  };

  const save = async () => {
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    if (form.type !== 'text' && !editing && !form.file) {
      toast.error('Choose an audio or video file');
      return;
    }
    if (form.file && form.file.size > DHIKR_MAX_FILE_BYTES) {
      toast.error('File must be 50 MB or smaller');
      return;
    }

    const body = new FormData();
    body.set('type', form.type);
    body.set('title', form.title.trim());
    body.set('description', form.description);
    body.set('language', form.language);
    body.set('arabic', form.arabic);
    body.set('transliteration', form.transliteration);
    body.set('translation', form.translation);
    body.set('source', form.source);
    body.set('body', form.body);
    body.set('published', String(form.published));
    body.set('featured', String(form.featured));
    body.set('featuredOrder', String(form.featuredOrder));
    body.set('sortOrder', String(form.sortOrder));
    if (form.collectionIds.length === 0) {
      body.set('collectionIds', '');
    } else {
      for (const collectionId of form.collectionIds) {
        body.append('collectionIds', collectionId);
      }
    }
    if (form.file) body.set('file', form.file);

    setSaving(true);
    try {
      await adminFetch(editing ? `/api/admin/dhikr/${editing.id}` : '/api/admin/dhikr', {
        method: editing ? 'PUT' : 'POST',
        body,
      });
      toast.success(editing ? 'Dhikr content updated' : 'Dhikr content created');
      setEditorOpen(false);
      setEditing(null);
      setForm(blankForm());
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr'] });
    } catch (saveError) {
      toast.error(
        saveError instanceof AdminApiError ? saveError.message : 'Could not save Dhikr content'
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminFetch(`/api/admin/dhikr/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success('Dhikr content deleted');
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr'] });
    } catch (deleteError) {
      toast.error(
        deleteError instanceof AdminApiError
          ? deleteError.message
          : 'Could not delete Dhikr content'
      );
    } finally {
      setDeleting(false);
    }
  };

  const toggleFeatured = async (item: AdminDhikrItem) => {
    try {
      await adminJson(`/api/admin/dhikr/${item.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ featured: !item.featured }),
      });
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr'] });
    } catch (featureError) {
      toast.error(
        featureError instanceof AdminApiError
          ? featureError.message
          : 'Could not update featured state'
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900 dark:text-stone-100">Dhikr library</h2>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Audio, video and reading content shown in the app&apos;s Dhikr screen.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2 bg-emerald-700 hover:bg-emerald-800 text-white">
          <Plus className="h-4 w-4" /> Add content
        </Button>
      </div>

      <Tabs value={adminTab} onValueChange={(value) => setAdminTab(value as 'content' | 'collections')}>
        <TabsList className="grid w-full max-w-xs grid-cols-2">
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="collections">Collections</TabsTrigger>
        </TabsList>

        <TabsContent value="content" className="mt-3">
      <Card className="border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <CardContent className="space-y-3 p-3">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <Input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search Dhikr content..."
                className="ps-9"
              />
            </div>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger aria-label="Filter by type">
                <SelectValue placeholder="All types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {DHIKR_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {type[0].toUpperCase() + type.slice(1)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={languageFilter} onValueChange={setLanguageFilter}>
              <SelectTrigger aria-label="Filter by language">
                <SelectValue placeholder="All languages" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All languages</SelectItem>
                {DHIKR_LANGUAGES.map((language) => (
                  <SelectItem key={language} value={language}>
                    {LANGUAGE_LABELS[language]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={publishedFilter} onValueChange={setPublishedFilter}>
              <SelectTrigger aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="true">Published</SelectItem>
                <SelectItem value="false">Drafts</SelectItem>
              </SelectContent>
            </Select>
            <Select value={featuredFilter} onValueChange={setFeaturedFilter}>
              <SelectTrigger aria-label="Filter by featured state">
                <SelectValue placeholder="All featured states" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All featured states</SelectItem>
                <SelectItem value="true">Featured</SelectItem>
                <SelectItem value="false">Not featured</SelectItem>
              </SelectContent>
            </Select>
            <Select value={collectionFilter} onValueChange={setCollectionFilter}>
              <SelectTrigger aria-label="Filter by collection">
                <SelectValue placeholder="All collections" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All collections</SelectItem>
                {collections.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-16 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                {error instanceof Error ? error.message : 'Failed to load Dhikr content'}
              </span>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 px-4 py-10 text-center text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">
              No Dhikr content yet. Add audio, video or a reading entry.
            </div>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800">
              {items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300">
                    {typeIcon(item.type)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {item.title}
                      </p>
                      <Badge variant="secondary" className="text-[10px] capitalize">
                        {item.type}
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        {LANGUAGE_LABELS[item.language]}
                      </Badge>
                      {!item.published && (
                        <Badge variant="secondary" className="text-[10px]">
                          Draft
                        </Badge>
                      )}
                      {item.featured && (
                        <Badge variant="outline" className="gap-1 text-[10px]">
                          <Star className="h-2.5 w-2.5 fill-current" />
                          Featured
                        </Badge>
                      )}
                      {item.collections.map((collection) => (
                        <Badge key={collection.id} variant="outline" className="text-[10px]">
                          {collection.name}
                        </Badge>
                      ))}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-stone-500 dark:text-stone-400">
                      {[item.source, item.translation, readableSize(item.mediaSize)]
                        .filter(Boolean)
                        .join(' · ') || 'No additional metadata'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {item.mediaUrl && (
                      <Button size="sm" variant="ghost" asChild>
                        <a href={item.mediaUrl} target="_blank" rel="noreferrer">
                          Open media
                        </a>
                      </Button>
                    )}
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${item.featured ? 'Unfeature' : 'Feature'} ${item.title}`}
                      aria-pressed={item.featured}
                      onClick={() => void toggleFeatured(item)}
                    >
                      <Star className={item.featured ? 'h-4 w-4 fill-current text-amber-500' : 'h-4 w-4'} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Edit ${item.title}`}
                      onClick={() => openEdit(item)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Delete ${item.title}`}
                      className="text-red-600 hover:text-red-700"
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {total > PAGE_SIZE && (
            <div className="flex items-center justify-between border-t border-stone-200 pt-3 text-xs text-stone-500 dark:border-stone-800">
              <span>
                {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} of {total}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={offset + PAGE_SIZE >= total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
        </TabsContent>

        <TabsContent value="collections" className="mt-3">
          <DhikrCollectionsManager />
        </TabsContent>
      </Tabs>

      <Dialog open={editorOpen} onOpenChange={(open) => !open && closeEditor()}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Dhikr content' : 'Add Dhikr content'}</DialogTitle>
            <DialogDescription>
              Media is stored in the configured Dhikr media directory. Maximum file size is 50 MB.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div>
              <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500">
                Type
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {DHIKR_TYPES.map((type) => (
                  <Button
                    key={type}
                    type="button"
                    variant={form.type === type ? 'default' : 'outline'}
                    disabled={Boolean(editing)}
                    onClick={() => setForm((previous) => ({ ...previous, type, file: null }))}
                    className="capitalize"
                  >
                    {typeIcon(type)} {type}
                  </Button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="dhikr-title">Title</Label>
                <Input
                  id="dhikr-title"
                  value={form.title}
                  maxLength={300}
                  onChange={(event) => setForm((previous) => ({ ...previous, title: event.target.value }))}
                />
              </div>
              <div>
                <Label>Language</Label>
                <Select
                  value={form.language}
                  onValueChange={(value) =>
                    setForm((previous) => ({ ...previous, language: value as DhikrLanguage }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DHIKR_LANGUAGES.map((language) => (
                      <SelectItem key={language} value={language}>
                        {LANGUAGE_LABELS[language]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="dhikr-sort">Sort order</Label>
                <Input
                  id="dhikr-sort"
                  type="number"
                  min={0}
                  max={100000}
                  value={form.sortOrder}
                  onChange={(event) =>
                    setForm((previous) => ({
                      ...previous,
                      sortOrder: Number(event.target.value) || 0,
                    }))
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="dhikr-description">Short description</Label>
                <Textarea
                  id="dhikr-description"
                  value={form.description}
                  rows={2}
                  maxLength={5000}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, description: event.target.value }))
                  }
                />
              </div>
            </div>

            {form.type !== 'text' && (
              <div className="rounded-xl border border-stone-200 p-3 dark:border-stone-800">
                <Label htmlFor="dhikr-file" className="flex items-center gap-2">
                  <Upload className="h-4 w-4" /> {form.type === 'audio' ? 'Audio file' : 'Video file'}
                </Label>
                <Input
                  id="dhikr-file"
                  type="file"
                  accept={mediaAccept(form.type)}
                  className="mt-2"
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, file: event.target.files?.[0] ?? null }))
                  }
                />
                <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                  {form.type === 'audio' ? 'MP3, M4A, AAC, OGG or WAV' : 'MP4, WebM or OGV'} · max 50 MB
                  {editing?.mediaUrl ? ' · choose a new file to replace the current one' : ''}
                </p>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label htmlFor="dhikr-arabic">Arabic text</Label>
                <Textarea
                  id="dhikr-arabic"
                  dir="rtl"
                  className="font-arabic"
                  value={form.arabic}
                  rows={2}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, arabic: event.target.value }))
                  }
                />
              </div>
              <div>
                <Label htmlFor="dhikr-transliteration">Transliteration</Label>
                <Textarea
                  id="dhikr-transliteration"
                  value={form.transliteration}
                  rows={2}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, transliteration: event.target.value }))
                  }
                />
              </div>
              <div>
                <Label htmlFor="dhikr-source">Source</Label>
                <Input
                  id="dhikr-source"
                  value={form.source}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, source: event.target.value }))
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="dhikr-translation">Translation / explanation</Label>
                <Textarea
                  id="dhikr-translation"
                  value={form.translation}
                  rows={3}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, translation: event.target.value }))
                  }
                />
              </div>
              <div className="sm:col-span-2">
                <Label htmlFor="dhikr-body">Long body (optional)</Label>
                <Textarea
                  id="dhikr-body"
                  value={form.body}
                  rows={5}
                  onChange={(event) =>
                    setForm((previous) => ({ ...previous, body: event.target.value }))
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <Switch
                  id="dhikr-published"
                  checked={form.published}
                  onCheckedChange={(checked) =>
                    setForm((previous) => ({ ...previous, published: checked }))
                  }
                />
                <Label htmlFor="dhikr-published">Published</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="dhikr-featured"
                  checked={form.featured}
                  onCheckedChange={(checked) =>
                    setForm((previous) => ({ ...previous, featured: checked }))
                  }
                />
                <Label htmlFor="dhikr-featured">Featured</Label>
              </div>
              {form.featured && (
                <div className="flex items-center gap-2">
                  <Label htmlFor="dhikr-featured-order" className="text-xs">
                    Featured order
                  </Label>
                  <Input
                    id="dhikr-featured-order"
                    type="number"
                    min={0}
                    max={100000}
                    className="h-8 w-24"
                    value={form.featuredOrder}
                    onChange={(event) =>
                      setForm((previous) => ({
                        ...previous,
                        featuredOrder: Number(event.target.value) || 0,
                      }))
                    }
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-stone-200 p-3 dark:border-stone-800">
              <Label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-stone-500">
                Collections
              </Label>
              {collections.length === 0 ? (
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Create a collection from the Collections tab first.
                </p>
              ) : (
                <div className="grid max-h-40 gap-2 overflow-y-auto sm:grid-cols-2">
                  {collections.map((item) => {
                    const checkboxId = `dhikr-collection-${item.id}`;
                    const checked = form.collectionIds.includes(item.id);
                    return (
                      <div key={item.id} className="flex items-center gap-2">
                        <Checkbox
                          id={checkboxId}
                          checked={checked}
                          onCheckedChange={(value) =>
                            setForm((previous) => ({
                              ...previous,
                              collectionIds:
                                value === true
                                  ? [...previous.collectionIds, item.id]
                                  : previous.collectionIds.filter((id) => id !== item.id),
                            }))
                          }
                        />
                        <Label htmlFor={checkboxId} className="truncate text-xs font-normal">
                          {item.name}
                        </Label>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeEditor} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {editing ? 'Save changes' : 'Create content'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete content?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.title} will be removed from the Dhikr library. Uploaded media is
              deleted too; bundled seed audio is left in place.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => void remove()}
              disabled={deleting}
            >
              {deleting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
