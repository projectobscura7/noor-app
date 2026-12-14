'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  FileText,
  Image,
  LayoutGrid,
  Sparkles,
  TrendingUp,
  Activity,
  ArrowRight,
  BarChart3,
  Bookmark,
  BookOpen,
  Hand,
  Heart,
  MessageSquare,
  CheckCircle,
  AlertCircle,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminFetch } from '@/lib/admin-client';
import { useAdminStore } from '@/stores/useAdminStore';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
} from 'recharts';
import { analyticsConfig } from '@/lib/analytics-config';
import { trackEvent } from '@/lib/analytics';

interface StatsData {
  contentCount: number;
  mediaCount: number;
  sections: number;
  features: number;
  recentActivity: { id: string; action: string; target: string; timestamp: string }[];
  systemInfo: {
    appVersion: string;
    framework: string;
    database: string;
    dbAvailable: boolean;
    emailConfigured?: boolean;
    emailTestingSender?: boolean;
  };
}

interface AnalyticsEvent {
  eventName: string;
  count: number;
  timestamp: string;
}

interface AnalyticsSummary {
  source: 'limited';
  totalUsers: number;
  signupsLast7d: number;
  activeUsersLast7d: number;
  openFeedback: number;
  totalFeedback: number;
  engagement: {
    bookmarks: number;
    versesRead: number;
    prayerLogs: number;
    dhikrSessions: number;
  };
  providerStatus: {
    ga: boolean;
    posthog: boolean;
    mixpanel: boolean;
  };
}

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};
const item = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.4, 0, 0.2, 1] as any } },
} as any;

export default function DashboardView() {
  const setActiveSection = useAdminStore((s) => s.setActiveSection);
  const queryClient = useQueryClient();

  const { data: stats, isLoading, isError, refetch, error: statsError } = useQuery<StatsData>({
    queryKey: ['admin-stats'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/stats');
      return res.json();
    },
    retry: false,
  });

  const {
    data: analytics,
    isLoading: analyticsLoading,
    isError: analyticsError,
  } = useQuery<AnalyticsSummary>({
    queryKey: ['admin-analytics-summary'],
    queryFn: async () => {
      const res = await adminFetch('/api/admin/analytics/summary');
      return res.json();
    },
    retry: false,
  });

  const testEventMutation = useMutation({
    mutationFn: async (eventName: string) => {
      trackEvent(eventName, { source: 'admin_dashboard', timestamp: Date.now() });
      return { success: true };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-analytics-summary'] });
    },
  });

  const statCards = [
    {
      title: 'Content Items',
      value: stats?.contentCount ?? 0,
      icon: FileText,
      color: 'text-emerald-600 bg-emerald-50',
      darkColor: 'dark:text-emerald-400 dark:bg-emerald-500/10',
    },
    {
      title: 'Media Files',
      value: stats?.mediaCount ?? 0,
      icon: Image,
      color: 'text-amber-600 bg-amber-50',
      darkColor: 'dark:text-amber-400 dark:bg-amber-500/10',
    },
    {
      title: 'Page Sections',
      value: stats?.sections ?? 6,
      icon: LayoutGrid,
      color: 'text-violet-600 bg-violet-50',
      darkColor: 'dark:text-violet-400 dark:bg-violet-500/10',
    },
    {
      title: 'App Features',
      value: stats?.features ?? 8,
      icon: Sparkles,
      color: 'text-rose-600 bg-rose-50',
      darkColor: 'dark:text-rose-400 dark:bg-rose-500/10',
    },
  ];

  const activityCards = [
    {
      title: 'Registered Users',
      value: analytics?.totalUsers ?? 0,
      icon: BarChart3,
      color: 'text-blue-600 bg-blue-50',
      darkColor: 'dark:text-blue-400 dark:bg-blue-500/10',
    },
    {
      title: 'Active Users (7 days)',
      value: analytics?.activeUsersLast7d ?? 0,
      icon: Activity,
      color: 'text-purple-600 bg-purple-50',
      darkColor: 'dark:text-purple-400 dark:bg-purple-500/10',
    },
    {
      title: 'Signups (7 days)',
      value: analytics?.signupsLast7d ?? 0,
      icon: TrendingUp,
      color: 'text-emerald-600 bg-emerald-50',
      darkColor: 'dark:text-emerald-400 dark:bg-emerald-500/10',
    },
    {
      title: 'Open Feedback',
      value: analytics?.openFeedback ?? 0,
      icon: MessageSquare,
      color: 'text-orange-600 bg-orange-50',
      darkColor: 'dark:text-orange-400 dark:bg-orange-500/10',
    },
    {
      title: 'Bookmarks',
      value: analytics?.engagement?.bookmarks ?? 0,
      icon: Bookmark,
      color: 'text-rose-600 bg-rose-50',
      darkColor: 'dark:text-rose-400 dark:bg-rose-500/10',
    },
    {
      title: 'Verses Read',
      value: analytics?.engagement?.versesRead ?? 0,
      icon: BookOpen,
      color: 'text-sky-600 bg-sky-50',
      darkColor: 'dark:text-sky-400 dark:bg-sky-500/10',
    },
    {
      title: 'Prayer Days Logged',
      value: analytics?.engagement?.prayerLogs ?? 0,
      icon: Hand,
      color: 'text-amber-600 bg-amber-50',
      darkColor: 'dark:text-amber-400 dark:bg-amber-500/10',
    },
    {
      title: 'Dhikr Sessions',
      value: analytics?.engagement?.dhikrSessions ?? 0,
      icon: Heart,
      color: 'text-teal-600 bg-teal-50',
      darkColor: 'dark:text-teal-400 dark:bg-teal-500/10',
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <Skeleton className="h-10 w-10 rounded-lg mb-3" />
                <Skeleton className="h-4 w-24 mb-1" />
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (isError || !stats) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title}>
                <CardContent className="p-5">
                  <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="mt-4">
                    <p className="text-2xl font-bold text-stone-900 dark:text-white">—</p>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <Card className="border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-red-700 dark:text-red-400">
                Failed to load dashboard statistics
              </p>
              <p className="text-xs text-red-600/80 dark:text-red-400/70 mt-0.5">
                {(statsError as { status?: number } | null)?.status === 401
                  ? 'Your admin session expired. Sign in again to continue.'
                  : 'The server may be unavailable. Retry in a moment.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Retry
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  try {
                    localStorage.removeItem('noor-admin-token');
                  } catch {}
                  window.location.reload();
                }}
              >
                Sign in again
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      {/* Read-only banner — driven by the API's actual no-DB signal (200 with
          systemInfo.dbAvailable=false), not by request errors. */}
      {stats.systemInfo?.dbAvailable === false && (
        <Card className="border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
          <CardContent className="p-4">
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Running in read-only mode — the database is not available on this deployment. Content editing and media uploads require a server with persistent storage.
            </p>
          </CardContent>
        </Card>
      )}

      {stats.systemInfo?.emailConfigured === false && (
        <Card className="border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30">
          <CardContent className="p-4">
            <p className="text-sm text-red-700 dark:text-red-400">
              Email delivery is not configured. Signup verification and password-reset emails will fail. Set RESEND_API_KEY and EMAIL_FROM.
            </p>
          </CardContent>
        </Card>
      )}

      {stats.systemInfo?.emailTestingSender && (
        <Card className="border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
          <CardContent className="p-4">
            <p className="text-sm text-amber-700 dark:text-amber-400">
              Email is using Resend&apos;s testing sender — only the Resend account owner can receive mail. Verify a domain at resend.com/domains and use an address on that domain.
            </p>
          </CardContent>
        </Card>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <motion.div key={card.title} variants={item}>
              <Card className="hover:shadow-md transition-shadow">
                <CardContent className="p-5">
                  <div className="flex items-start justify-between">
                    <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <Badge variant="secondary" className="text-xs font-normal">
                      <TrendingUp className="w-3 h-3 mr-1" />
                      Live
                    </Badge>
                  </div>
                  <div className="mt-4">
                    <p className="text-2xl font-bold text-stone-900 dark:text-white">{card.value}</p>
                    <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {/* Quick Actions & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Quick Actions */}
        <motion.div variants={item}>
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                Quick Actions
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {[
                { label: 'Edit Home Content', section: 'content' },
                { label: 'Upload Media', section: 'media' },
                { label: 'App Settings', section: 'settings' },
                { label: 'Preview Site', section: 'preview' },
              ].map((action) => (
                <Button
                  key={action.section}
                  variant="ghost"
                  className="w-full justify-between h-11 px-4 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
                  onClick={() => setActiveSection(action.section)}
                >
                  <span>{action.label}</span>
                  <ArrowRight className="w-4 h-4 text-stone-400" />
                </Button>
              ))}
            </CardContent>
          </Card>
        </motion.div>

        {/* Recent Activity */}
        <motion.div variants={item} className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="pb-3">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-emerald-600" />
                Recent Activity
              </CardTitle>
            </CardHeader>
            <CardContent>
              {stats?.recentActivity && stats.recentActivity.length > 0 ? (
                <div className="space-y-3">
                  {stats.recentActivity.map((activity) => (
                    <div
                      key={activity.id}
                      className="flex items-center gap-3 p-2.5 rounded-lg bg-stone-50 dark:bg-stone-800/50"
                    >
                      <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-500/10 flex items-center justify-center shrink-0">
                        <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-stone-800 dark:text-stone-200 truncate">
                          {activity.action} &mdash; {activity.target}
                        </p>
                        <p className="text-xs text-stone-400">
                          {new Date(activity.timestamp).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-stone-400">
                  <Activity className="w-8 h-8 mb-2 opacity-40" />
                  <p className="text-sm">No recent activity yet</p>
                  <p className="text-xs mt-1">Changes will appear here</p>
                </div>
              )}
            </CardContent>
          </Card>
        </motion.div>
      </div>

      {/* System Info */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">System Information</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: 'Version', value: stats?.systemInfo?.appVersion ?? '—' },
                { label: 'Framework', value: stats?.systemInfo?.framework ?? '—' },
                { label: 'Database', value: stats?.systemInfo?.database ?? '—' },
                {
                  label: 'DB Status',
                  value: stats?.systemInfo?.dbAvailable ? 'Connected' : 'Fallback Mode',
                },
              ].map((info) => (
                <div key={info.label}>
                  <p className="text-xs text-stone-400 uppercase tracking-wider font-medium">{info.label}</p>
                  <p className="text-sm font-medium text-stone-700 dark:text-stone-300 mt-0.5">{info.value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </motion.div>

      {/* Platform Activity — real database totals (always available) */}
      <motion.div variants={item}>
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base font-semibold flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-emerald-600" />
                Platform Activity
                <Badge variant="secondary" className="text-[10px]">
                  Database totals
                </Badge>
              </CardTitle>
              {!analyticsError && (analytics?.openFeedback ?? 0) > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs gap-1.5"
                  onClick={() => setActiveSection('feedback')}
                >
                  Review feedback
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Provider Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { name: 'Google Analytics 4', enabled: analyticsConfig.ga.enabled, status: analytics?.providerStatus?.ga, icon: CheckCircle },
                { name: 'PostHog', enabled: analyticsConfig.posthog.enabled, status: analytics?.providerStatus?.posthog, icon: BarChart3 },
                { name: 'Mixpanel', enabled: analyticsConfig.mixpanel.enabled, status: analytics?.providerStatus?.mixpanel, icon: Activity },
              ].map((provider) => (
                <div key={provider.name} className="flex items-center gap-3 p-3 rounded-lg bg-stone-50 dark:bg-stone-800/50">
                  <provider.icon className={`w-5 h-5 ${provider.enabled ? 'text-emerald-600' : 'text-stone-400'}`} />
                  <div className="flex-1">
                    <p className="text-sm font-medium text-stone-700 dark:text-stone-300">{provider.name}</p>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {provider.enabled ? (provider.status ? 'Connected' : 'Configured') : 'Not configured'}
                    </p>
                  </div>
                  <span className={`w-2 h-2 rounded-full ${provider.enabled && provider.status ? 'bg-emerald-500' : provider.enabled ? 'bg-amber-500' : 'bg-stone-300 dark:bg-stone-600'}`} />
                </div>
              ))}
            </div>

            {/* Database totals */}
            {analyticsError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30 p-4">
                <p className="text-sm font-medium text-red-700 dark:text-red-400">
                  Failed to load platform totals
                </p>
                <p className="text-xs text-red-600/80 dark:text-red-400/70 mt-0.5">
                  Counts are hidden rather than shown as zeros.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {activityCards.map((card) => {
                  const Icon = card.icon;
                  return (
                    <Card key={card.title} className="hover:shadow-md transition-shadow">
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between">
                          <div className={`p-2.5 rounded-xl ${card.color} ${card.darkColor}`}>
                            <Icon className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="mt-4">
                          {analyticsLoading ? (
                            <>
                              <Skeleton className="h-7 w-16" />
                              <Skeleton className="h-3.5 w-24 mt-2" />
                            </>
                          ) : (
                            <>
                              <p className="text-2xl font-bold text-stone-900 dark:text-white">{card.value}</p>
                              <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">{card.title}</p>
                            </>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Event pipeline not implemented yet — the summary endpoint
                returns real DB aggregates marked source: 'limited' (F005). */}
            <div className="text-xs text-stone-500 dark:text-stone-400 pt-1">
              {analyticsLoading
                ? 'Loading database totals…'
                : 'These are real database totals (accounts, activity rows and feedback). Page-view and click analytics require an external provider and an event pipeline.'}
            </div>

            {(analyticsConfig.ga.enabled || analyticsConfig.posthog.enabled || analyticsConfig.mixpanel.enabled) ? (
              <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                <span className="text-xs text-stone-500 dark:text-stone-400 self-center mr-2">Test Events:</span>
                {['page_view', 'cta_click', 'form_submit', 'feature_interaction', 'auth_event'].map((event) => (
                  <Button
                    key={event}
                    variant="outline"
                    size="sm"
                    onClick={() => testEventMutation.mutate(event)}
                    disabled={testEventMutation.isPending}
                    className="text-xs h-8 px-3"
                  >
                    {testEventMutation.isPending ? '...' : event}
                  </Button>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800/40 p-4">
                <p className="text-sm font-medium text-stone-700 dark:text-stone-300 flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-stone-400" />
                  External analytics providers are not configured
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                  Set <code>NEXT_PUBLIC_GA_ID</code>, <code>NEXT_PUBLIC_POSTHOG_KEY</code> or{' '}
                  <code>NEXT_PUBLIC_MIXPANEL_TOKEN</code> to enable event tracking. The database totals above
                  keep working without them.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </motion.div>
    </motion.div>
  );
}