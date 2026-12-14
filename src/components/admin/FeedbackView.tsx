'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bug,
  Lightbulb,
  MessageSquare,
  Star,
  Mail,
  Trash2,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminFetch } from '@/lib/admin-client';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type FeedbackStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
type FeedbackType = 'BUG' | 'FEATURE' | 'RATING' | 'GENERAL' | 'CONTACT';

interface FeedbackItem {
  id: string;
  type: FeedbackType;
  title: string;
  content: string;
  email: string | null;
  url: string | null;
  rating: number | null;
  status: FeedbackStatus;
  priority: number;
  createdAt: string;
  updatedAt: string;
  user: { id: string; email: string; name: string | null } | null;
}

interface FeedbackResponse {
  items: FeedbackItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
  counts: Record<FeedbackStatus, number>;
}

const STATUS_OPTIONS: { value: FeedbackStatus; label: string }[] = [
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In progress' },
  { value: 'RESOLVED', label: 'Resolved' },
  { value: 'CLOSED', label: 'Closed' },
];

const STATUS_STYLES: Record<FeedbackStatus, string> = {
  OPEN: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  IN_PROGRESS: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300',
  RESOLVED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  CLOSED: 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300',
};

const TYPE_LABELS: Record<FeedbackType, string> = {
  BUG: 'Bug',
  FEATURE: 'Feature',
  RATING: 'Rating',
  GENERAL: 'General',
  CONTACT: 'Contact',
};

const PAGE_SIZE = 20;

export default function FeedbackView() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<'ALL' | FeedbackStatus>('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(searchInput.trim(), 300);

  const { data, isLoading, isError, refetch } = useQuery<FeedbackResponse>({
    queryKey: ['admin-feedback', statusFilter, search, page],
    queryFn: async () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search) params.set('search', search);
      const res = await adminFetch(`/api/admin/feedback?${params.toString()}`);
      return res.json();
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: FeedbackStatus }) => {
      const res = await adminFetch(`/api/admin/feedback/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-summary'] });
      toast.success('Feedback updated');
    },
    onError: () => toast.error('Failed to update feedback'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await adminFetch(`/api/admin/feedback/${id}`, { method: 'DELETE' });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-feedback'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-summary'] });
      toast.success('Feedback deleted');
    },
    onError: () => toast.error('Failed to delete feedback'),
  });

  const handleFilter = (next: 'ALL' | FeedbackStatus) => {
    setStatusFilter(next);
    setPage(1);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-56 rounded-lg bg-stone-200/60 dark:bg-stone-800/60 animate-pulse" />
        <div className="h-64 rounded-2xl bg-stone-200/40 dark:bg-stone-800/40 animate-pulse" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-8 text-center">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-white mb-1">
          Failed to load feedback
        </h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">
          Your admin session may have expired, or the server is unavailable.
        </p>
        <Button variant="outline" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const { items, pagination, counts } = data;
  const totalAll = counts.OPEN + counts.IN_PROGRESS + counts.RESOLVED + counts.CLOSED;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-white">Feedback Inbox</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
            {counts.OPEN} open · {pagination.total} matching
          </p>
        </div>
        <Input
          placeholder="Search feedback..."
          aria-label="Search feedback"
          value={searchInput}
          onChange={(event) => {
            setSearchInput(event.target.value);
            setPage(1);
          }}
          className="w-full sm:w-72"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={statusFilter === 'ALL'}
          onClick={() => handleFilter('ALL')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
            statusFilter === 'ALL'
              ? 'bg-emerald-700 text-white'
              : 'bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300'
          )}
        >
          All <span className="tabular-nums opacity-80">{totalAll}</span>
        </button>
        {STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={statusFilter === option.value}
            onClick={() => handleFilter(option.value)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors',
              statusFilter === option.value
                ? 'bg-emerald-700 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200 dark:bg-stone-800 dark:text-stone-300'
            )}
          >
            {option.label} <span className="tabular-nums opacity-80">{counts[option.value]}</span>
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 p-10 text-center">
          <MessageSquare className="mx-auto mb-3 h-8 w-8 text-stone-400" />
          <p className="text-sm font-medium text-stone-700 dark:text-stone-300">
            No feedback matches these filters
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/60 p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="inline-flex items-center gap-1 rounded-md bg-stone-100 dark:bg-stone-800 px-2 py-0.5 text-[11px] font-medium text-stone-700 dark:text-stone-300">
                      {item.type === 'BUG' ? (
                        <Bug className="h-3 w-3" />
                      ) : item.type === 'FEATURE' ? (
                        <Lightbulb className="h-3 w-3" />
                      ) : item.type === 'RATING' ? (
                        <Star className="h-3 w-3" />
                      ) : (
                        <MessageSquare className="h-3 w-3" />
                      )}
                      {TYPE_LABELS[item.type]}
                    </span>
                    <span
                      className={cn(
                        'rounded-md px-2 py-0.5 text-[11px] font-medium',
                        STATUS_STYLES[item.status]
                      )}
                    >
                      {STATUS_OPTIONS.find((option) => option.value === item.status)?.label ??
                        item.status}
                    </span>
                    {item.rating != null && (
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        {Array.from({ length: 5 }, (_, index) => (
                          <Star
                            key={index}
                            className={cn(
                              'h-3 w-3',
                              index < item.rating! ? 'fill-current' : 'opacity-30'
                            )}
                          />
                        ))}
                      </span>
                    )}
                  </div>
                  <h2 className="text-sm font-semibold text-stone-900 dark:text-white break-words">
                    {item.title}
                  </h2>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-stone-600 dark:text-stone-300">
                    {item.content}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    {(item.user?.email || item.email) && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3 w-3" />
                        {item.user?.email ?? item.email}
                      </span>
                    )}
                    {item.url && (
                      <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.url}</span>
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <select
                    aria-label={`Status for ${item.title}`}
                    value={item.status}
                    disabled={statusMutation.isPending}
                    onChange={(event) =>
                      statusMutation.mutate({
                        id: item.id,
                        status: event.target.value as FeedbackStatus,
                      })
                    }
                    className="h-8 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2 text-xs text-stone-800 dark:text-stone-200"
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={`Delete feedback: ${item.title}`}
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(item.id)}
                    className="h-8 w-8 p-0 text-red-600 hover:text-red-700"
                  >
                    {deleteMutation.isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((current) => current + 1)}
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
