'use client';

import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { AdminApiError, adminFetch, adminJson } from '@/lib/admin-client';
import type { AdminDhikrCollection } from '@/lib/dhikr-collection';

interface FormState {
  name: string;
  description: string;
  sortOrder: number;
}

const BLANK: FormState = { name: '', description: '', sortOrder: 0 };

export default function DhikrCollectionsManager() {
  const queryClient = useQueryClient();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<AdminDhikrCollection | null>(null);
  const [form, setForm] = useState<FormState>(BLANK);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminDhikrCollection | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-dhikr-collections'],
    queryFn: () =>
      adminJson<{ items: AdminDhikrCollection[] }>('/api/admin/dhikr/collections'),
  });

  const items = useMemo(() => data?.items ?? [], [data]);

  const openCreate = () => {
    setEditing(null);
    setForm(BLANK);
    setEditorOpen(true);
  };

  const openEdit = (item: AdminDhikrCollection) => {
    setEditing(item);
    setForm({
      name: item.name,
      description: item.description ?? '',
      sortOrder: item.sortOrder,
    });
    setEditorOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setSaving(true);
    try {
      await adminJson(
        editing
          ? `/api/admin/dhikr/collections/${editing.id}`
          : '/api/admin/dhikr/collections',
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify({
            name: form.name.trim(),
            description: form.description.trim() || null,
            sortOrder: form.sortOrder,
          }),
        }
      );
      toast.success(editing ? 'Collection updated' : 'Collection created');
      setEditorOpen(false);
      setEditing(null);
      setForm(BLANK);
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr-collections'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr'] });
    } catch (saveError) {
      toast.error(
        saveError instanceof AdminApiError ? saveError.message : 'Could not save collection'
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminFetch(`/api/admin/dhikr/collections/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      toast.success('Collection deleted');
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr-collections'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dhikr'] });
    } catch (deleteError) {
      toast.error(
        deleteError instanceof AdminApiError
          ? deleteError.message
          : 'Could not delete collection'
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            Collections
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Group Dhikr entries into admin-curated shelves. An entry can belong to
            several collections.
          </p>
        </div>
        <Button onClick={openCreate} className="gap-2 bg-emerald-700 hover:bg-emerald-800 text-white">
          <Plus className="h-4 w-4" /> Add collection
        </Button>
      </div>

      <Card className="border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
        <CardContent className="p-3">
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : isError ? (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                {error instanceof Error ? error.message : 'Failed to load collections'}
              </span>
              <Button size="sm" variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 px-4 py-10 text-center text-sm text-stone-500 dark:border-stone-700 dark:text-stone-400">
              No collections yet. Create one, then assign content from the editor.
            </div>
          ) : (
            <div className="divide-y divide-stone-200 dark:divide-stone-800">
              {items.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-stone-900 dark:text-stone-100">
                        {item.name}
                      </p>
                      <span className="text-[10px] text-stone-500 dark:text-stone-400">
                        {item.itemCount} item{item.itemCount === 1 ? '' : 's'} · order{' '}
                        {item.sortOrder}
                      </span>
                    </div>
                    {item.description && (
                      <p className="mt-0.5 truncate text-[11px] text-stone-500 dark:text-stone-400">
                        {item.description}
                      </p>
                    )}
                  </div>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Edit ${item.name}`}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label={`Delete ${item.name}`}
                    className="text-red-600 hover:text-red-700"
                    onClick={() => setDeleteTarget(item)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={editorOpen} onOpenChange={(open) => !open && !saving && setEditorOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit collection' : 'Add collection'}</DialogTitle>
            <DialogDescription>
              Collection names are visible to users in the Dhikr screen.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label htmlFor="dhikr-collection-name">Name</Label>
              <Input
                id="dhikr-collection-name"
                value={form.name}
                maxLength={80}
                onChange={(event) =>
                  setForm((previous) => ({ ...previous, name: event.target.value }))
                }
              />
            </div>
            <div>
              <Label htmlFor="dhikr-collection-description">Description (optional)</Label>
              <Textarea
                id="dhikr-collection-description"
                value={form.description}
                rows={2}
                maxLength={1000}
                onChange={(event) =>
                  setForm((previous) => ({
                    ...previous,
                    description: event.target.value,
                  }))
                }
              />
            </div>
            <div>
              <Label htmlFor="dhikr-collection-sort">Sort order</Label>
              <Input
                id="dhikr-collection-sort"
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditorOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => void save()} disabled={saving}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {editing ? 'Save changes' : 'Create collection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete collection?</DialogTitle>
            <DialogDescription>
              {deleteTarget?.name} will be removed. Content stays in the library and
              only loses this collection membership.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void remove()} disabled={deleting}>
              {deleting && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
