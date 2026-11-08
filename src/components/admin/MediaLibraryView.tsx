'use client';

import { useState, useCallback, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Upload,
  Image as ImageIcon,
  Trash2,
  Copy,
  X,
  FileIcon,
  Loader2,
  ImagePlus,
  AlertCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import { adminFetch } from '@/lib/admin-client';

interface MediaItem {
  id: string;
  filename: string;
  url: string;
  mimeType: string;
  size: number;
  alt: string | null;
  folder: string;
  createdAt: string;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isImage(mimeType: string): boolean {
  return mimeType.startsWith('image/');
}

export default function MediaLibraryView() {
  const [dragOver, setDragOver] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  const { data: media, isLoading, isError, refetch } = useQuery<MediaItem[]>({
    queryKey: ['admin-media'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/media');
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (files: FileList) => {
      const results: Array<{ id: string; url: string; filename: string }> = [];
      const failures: string[] = [];
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append('file', file);
        try {
          const res = await adminFetch('/api/admin/media', {
            method: 'POST',
            body: formData,
          });
          results.push(await res.json());
        } catch (error) {
          failures.push(`${file.name}: ${(error as Error).message}`);
        }
      }
      if (failures.length > 0) {
        // Surface partial failures instead of claiming everything uploaded.
        throw new Error(
          `${results.length} uploaded, ${failures.length} failed — ${failures.slice(0, 3).join('; ')}`
        );
      }
      return results;
    },
    onSuccess: (results) => {
      queryClient.invalidateQueries({ queryKey: ['admin-media'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      toast.success(`${results.length} file${results.length > 1 ? 's' : ''} uploaded`);
    },
    onError: (error) => {
      queryClient.invalidateQueries({ queryKey: ['admin-media'] });
      toast.error((error as Error).message || 'Upload failed');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await adminFetch(`/api/admin/media?id=${id}`, {
        method: 'DELETE',
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-media'] });
      queryClient.invalidateQueries({ queryKey: ['admin-stats'] });
      setDeleteTarget(null);
      toast.success('File deleted');
    },
    onError: () => {
      toast.error('Delete failed');
    },
  });

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (e.dataTransfer.files.length > 0 && !uploadMutation.isPending) {
        uploadMutation.mutate(e.dataTransfer.files);
      }
    },
    [uploadMutation]
  );

  const handleFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        uploadMutation.mutate(e.target.files);
        e.target.value = '';
      }
    },
    [uploadMutation]
  );

  const handleCopyUrl = useCallback((url: string) => {
    navigator.clipboard.writeText(url);
    toast.success('URL copied to clipboard');
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Card className="border-2 border-dashed border-stone-200 dark:border-stone-700">
          <CardContent className="p-8 flex flex-col items-center justify-center min-h-[200px]">
            <Skeleton className="h-10 w-10 rounded-xl mb-3" />
            <Skeleton className="h-5 w-36 mb-1" />
            <Skeleton className="h-4 w-48" />
          </CardContent>
        </Card>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="aspect-square rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-8 text-center">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-white mb-1">Failed to load media</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">
          An empty gallery here would be misleading — the request failed.
        </p>
        <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Upload Zone */}
      <Card
        className={`border-2 border-dashed transition-colors cursor-pointer ${
          dragOver
            ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-500/5'
            : 'border-stone-200 dark:border-stone-700 hover:border-stone-300 dark:hover:border-stone-600'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <CardContent className="p-8 flex flex-col items-center justify-center min-h-[180px]">
          {uploadMutation.isPending ? (
            <>
              <Loader2 className="w-10 h-10 text-emerald-500 animate-spin mb-3" />
              <p className="text-sm font-medium text-stone-600 dark:text-stone-400">Uploading...</p>
            </>
          ) : (
            <>
              <motion.div
                animate={dragOver ? { scale: 1.1 } : { scale: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="w-12 h-12 rounded-2xl bg-stone-100 dark:bg-stone-800 flex items-center justify-center mb-3"
              >
                <Upload className="w-5 h-5 text-stone-500 dark:text-stone-400" />
              </motion.div>
              <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
                Drop files here or click to upload
              </p>
              <p className="text-xs text-stone-400 mt-1">
                Images, documents, and other media files
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,application/epub+zip"
        onChange={handleFileSelect}
      />

      {/* Media Grid */}
      {!media || media.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-stone-400">
          <ImagePlus className="w-12 h-12 mb-3 opacity-30" />
          <p className="text-sm font-medium">No media files yet</p>
          <p className="text-xs mt-1">Upload your first file above</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <AnimatePresence>
            {media.map((item, index) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ delay: index * 0.03 }}
              >
                <Card className="group overflow-hidden hover:shadow-md transition-shadow">
                  {/* Thumbnail */}
                  <div className="aspect-square bg-stone-100 dark:bg-stone-800 relative overflow-hidden">
                    {isImage(item.mimeType) ? (
                      <img
                        src={item.url}
                        alt={item.alt || item.filename}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <FileIcon className="w-8 h-8 text-stone-300 dark:text-stone-600" />
                      </div>
                    )}

                    {/* Overlay actions */}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center gap-1.5 opacity-0 group-hover:opacity-100">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-8 w-8 rounded-lg"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleCopyUrl(item.url);
                        }}
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="destructive"
                        className="h-8 w-8 rounded-lg"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTarget(item);
                        }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Info */}
                  <CardContent className="p-2.5">
                    <p className="text-xs font-medium text-stone-700 dark:text-stone-300 truncate">
                      {item.filename}
                    </p>
                    <p className="text-[10px] text-stone-400 mt-0.5">{formatSize(item.size)}</p>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-500" />
              Delete File
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &ldquo;{deleteTarget?.filename}&rdquo;? This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4 mr-1.5" />
              )}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}