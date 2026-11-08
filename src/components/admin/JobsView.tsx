'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { adminFetch } from '@/lib/admin-client';
import { toast } from 'sonner';
import { Activity, Clock, CheckCircle2, XCircle, CalendarClock, Loader2 } from 'lucide-react';

interface JobStats {
  pending: number;
  running: number;
  completed: number;
  failed: number;
  scheduled: number;
}

const STAT_CARDS: Array<{
  key: keyof JobStats;
  label: string;
  icon: typeof Activity;
  className: string;
}> = [
  { key: 'pending', label: 'Pending', icon: Clock, className: 'text-amber-600' },
  { key: 'running', label: 'Running', icon: Loader2, className: 'text-blue-600' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, className: 'text-emerald-600' },
  { key: 'failed', label: 'Failed', icon: XCircle, className: 'text-red-600' },
  { key: 'scheduled', label: 'Scheduled', icon: CalendarClock, className: 'text-violet-600' },
];

/** Maintenance actions that need no payload. */
const ACTIONS = [
  { type: 'cleanup-cache', label: 'Clean cache' },
  { type: 'cleanup-db', label: 'Clean database' },
  { type: 'flush-analytics', label: 'Flush analytics' },
] as const;

export default function JobsView() {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<{ stats: JobStats }>({
    queryKey: ['admin-jobs-stats'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/jobs');
      return res.json();
    },
    refetchInterval: 15_000,
    retry: false,
  });

  const enqueueMutation = useMutation({
    mutationFn: async (type: string) => {
      const res = await adminFetch('/api/admin/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, payload: {} }),
      });
      return res.json();
    },
    onSuccess: (_result, type) => {
      toast.success(`Queued ${type}`);
      void queryClient.invalidateQueries({ queryKey: ['admin-jobs-stats'] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Failed to queue job');
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {STAT_CARDS.map((card) => (
            <Card key={card.key}>
              <CardContent className="p-5">
                <div className="h-9 w-9 rounded-xl bg-stone-200/60 dark:bg-stone-800/60 animate-pulse mb-3" />
                <div className="h-7 w-12 rounded bg-stone-200/60 dark:bg-stone-800/60 animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="rounded-2xl border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/20 p-8 text-center">
        <h2 className="text-lg font-semibold text-stone-900 dark:text-white mb-1">Failed to load job statistics</h2>
        <p className="text-sm text-stone-500 dark:text-stone-400 mb-4">
          Your admin session may have expired, or the server is unavailable.
        </p>
        <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }

  const stats = data.stats;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-stone-800 dark:text-stone-200">Background Jobs</h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
          Queue status refreshes every 15 seconds. Jobs run in-process; Redis mirrors records when configured.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {STAT_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.key}>
              <CardContent className="p-5">
                <div className={`p-2.5 rounded-xl bg-stone-100 dark:bg-stone-800/60 w-fit ${card.className}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <p className="mt-3 text-2xl font-bold text-stone-900 dark:text-white tabular-nums">
                  {stats?.[card.key] ?? 0}
                </p>
                <p className="text-sm text-stone-500 dark:text-stone-400">{card.label}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            Maintenance actions
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {ACTIONS.map((action) => (
            <Button
              key={action.type}
              variant="outline"
              size="sm"
              disabled={enqueueMutation.isPending}
              onClick={() => enqueueMutation.mutate(action.type)}
            >
              {action.label}
            </Button>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
